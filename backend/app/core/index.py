import ast
import io
import tokenize
from dataclasses import dataclass, field
from pathlib import PurePosixPath

import networkx as nx
from fastapi import HTTPException

FUNCTION = (ast.FunctionDef, ast.AsyncFunctionDef)
ROUTE_VERBS = {"get", "post", "put", "patch", "delete", "head", "options", "websocket"}


@dataclass
class Symbol:
    id: str
    name: str
    file: str
    module: str
    type: str
    line: int
    end_line: int
    endpoint: str | None = None

    def source_from(self, text: str) -> str:
        return "\n".join(text.splitlines()[self.line - 1:self.end_line])


@dataclass
class Scope:
    imports: dict[str, str] = field(default_factory=dict)
    locals: set[str] = field(default_factory=set)
    calls: list[ast.Call] = field(default_factory=list)


@dataclass
class Definition:
    symbol: Symbol
    scope: Scope
    owner: str | None


@dataclass
class Repository:
    name: str
    graph: nx.DiGraph
    symbols: dict[str, Symbol]
    files: dict[str, str]
    warnings: list[str]

    def summary(self, repo_id: str) -> dict:
        return {
            "repository_id": repo_id, "name": self.name, "warnings": self.warnings,
            "stats": {
                "python_files": len(self.files),
                "functions": sum(item.type in {"function", "method", "endpoint"} for item in self.symbols.values()),
                "endpoints": sum(item.type == "endpoint" for item in self.symbols.values()),
                "tests": sum(item.type == "test" for item in self.symbols.values()),
                "edges": self.graph.number_of_edges(),
            },
        }


def dotted(node: ast.AST) -> str | None:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        base = dotted(node.value)
        if base:
            return base + "." + node.attr
    return None


class CollectScope(ast.NodeVisitor):
    def __init__(self, package: str, scope: Scope):
        self.package = package
        self.scope = scope

    def visit_FunctionDef(self, node):
        self.scope.locals.add(node.name)

    visit_AsyncFunctionDef = visit_FunctionDef
    visit_ClassDef = visit_FunctionDef

    def visit_Lambda(self, node):
        return

    def visit_Name(self, node):
        if isinstance(node.ctx, (ast.Store, ast.Del)):
            self.scope.locals.add(node.id)

    def visit_Import(self, node):
        for item in node.names:
            first = item.name.split(".")[0]
            self.scope.imports[item.asname or first] = item.name if item.asname else first

    def visit_ImportFrom(self, node):
        parts = self.package.split(".") if self.package else []
        if node.level > len(parts):
            return
        if node.level:
            parts = parts[:len(parts) - node.level + 1]
        else:
            parts = []
        if node.module:
            parts.append(node.module)
        for item in node.names:
            if item.name != "*":
                self.scope.imports[item.asname or item.name] = ".".join([*parts, item.name])

    def visit_Call(self, node):
        self.scope.calls.append(node)
        self.generic_visit(node)


def route_label(node) -> str | None:
    for decorator in node.decorator_list:
        if not isinstance(decorator, ast.Call) or not isinstance(decorator.func, ast.Attribute):
            continue
        verb = decorator.func.attr
        path = decorator.args[0] if decorator.args else next(
            (keyword.value for keyword in decorator.keywords if keyword.arg == "path"), None)
        if verb in ROUTE_VERBS and isinstance(path, ast.Constant) and isinstance(path.value, str) and path.value.startswith("/"):
            return f"{verb.upper()} {path.value}"
    return None


def definitions(body, file, module, package, owner=None):
    for node in body:
        if isinstance(node, ast.ClassDef):
            name = f"{owner}.{node.name}" if owner else node.name
            yield from definitions(node.body, file, module, package, name)
        if not isinstance(node, FUNCTION):
            continue
        qualified = f"{owner}.{node.name}" if owner else node.name
        endpoint = route_label(node)
        path = PurePosixPath(file)
        is_test = node.name.startswith("test_") and (path.stem.startswith("test_") or path.stem.endswith("_test") or "tests" in path.parts)
        kind = "test" if is_test else "endpoint" if endpoint else "method" if owner else "function"
        first = min([node.lineno, *(decorator.lineno for decorator in node.decorator_list)])
        symbol = Symbol(f"{module}:{qualified}", node.name, file, module, kind, first, node.end_lineno, endpoint)
        args = node.args
        scope = Scope(locals={arg.arg for arg in [*args.posonlyargs, *args.args, *args.kwonlyargs, args.vararg, args.kwarg] if arg})
        visitor = CollectScope(package, scope)
        for statement in node.body:
            visitor.visit(statement)
        yield Definition(symbol, scope, owner)


def resolve(name, definition, module_scope, imports_by_module, lookup):
    if not name:
        return None
    module = definition.symbol.module
    first, _, tail = name.partition(".")
    scope = definition.scope
    if first in scope.locals:
        if definition.owner and first in {"self", "cls"}:
            return lookup.get(f"{module}.{definition.owner}.{tail}")
        return None
    if first not in scope.imports:
        candidate = lookup.get(f"{module}.{name}")
        if candidate:
            return candidate
    replacement = scope.imports.get(first, module_scope.imports.get(first))
    if not replacement:
        return None
    path = replacement + ("." + tail if tail else "")
    seen = set()
    while path not in seen:
        if path in lookup:
            return lookup[path]
        seen.add(path)
        parts = path.split(".")
        for split in range(len(parts) - 1, 0, -1):
            exports = imports_by_module.get(".".join(parts[:split]), {})
            if parts[split] in exports:
                path = ".".join([exports[parts[split]], *parts[split + 1:]])
                break
        else:
            return None
    return None


def source_layout(sources):
    return any(path.startswith("src/") for path in sources) and "src/__init__.py" not in sources


def module_names(path, src_layout):
    parts = list(PurePosixPath(path.removeprefix("src/") if src_layout else path).with_suffix("").parts)
    is_package = parts[-1] == "__init__"
    if is_package and len(parts) > 1:
        parts.pop()
    module = ".".join(parts)
    return module, module if is_package else ".".join(parts[:-1])


def index_repository(name: str, sources: dict[str, bytes | str], *, src_layout=None) -> Repository:
    files, scopes, indexed = {}, {}, {}
    warnings = []
    if src_layout is None:
        src_layout = source_layout(sources)
    for path, payload in sorted(sources.items()):
        try:
            if isinstance(payload, bytes):
                encoding, _ = tokenize.detect_encoding(io.BytesIO(payload).readline)
                text = payload.decode(encoding)
            else:
                text = payload
            tree = ast.parse(text, filename=path)
        except (SyntaxError, UnicodeError, ValueError, LookupError, RecursionError):
            warnings.append(f"Skipped {path} because it could not be parsed as Python.")
            continue
        files[path] = text
        module, package = module_names(path, src_layout)
        if module in scopes:
            warnings.append(f"Skipped duplicate module name {module} in {path}.")
            continue
        scope = scopes[module] = Scope()
        CollectScope(package, scope).visit(tree)
        for definition in definitions(tree.body, path, module, package):
            key = definition.symbol.id
            if key in indexed:
                warnings.append(f"Multiple definitions of {key}; indexed the final definition.")
            indexed[key] = definition

    if not files:
        raise HTTPException(422, "No Python files could be parsed.")
    symbols = {key: definition.symbol for key, definition in indexed.items()}
    if len(symbols) > 12000:
        raise HTTPException(413, "This repository contains too many functions to index.")
    graph = nx.DiGraph()
    graph.add_nodes_from(symbols)
    lookup = {key.replace(":", ".", 1): key for key in indexed}
    imports_by_module = {module: scope.imports for module, scope in scopes.items()}
    unresolved = 0
    for key, definition in indexed.items():
        symbol = definition.symbol
        for call in definition.scope.calls:
            target = resolve(dotted(call.func), definition, scopes[symbol.module], imports_by_module, lookup)
            if target:
                graph.add_edge(key, target, type="tests" if symbol.type == "test" else "calls", line=call.lineno)
            else:
                unresolved += 1
    if unresolved:
        warnings.append(f"{unresolved} call site(s) did not resolve to indexed functions, including external or dynamic calls.")
    return Repository(name, graph, symbols, files, warnings)
