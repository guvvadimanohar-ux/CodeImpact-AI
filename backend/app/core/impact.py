import ast
import difflib
from collections import Counter, deque
from dataclasses import asdict
from pathlib import PurePosixPath
from textwrap import dedent

from fastapi import HTTPException

from .index import FUNCTION, CollectScope, Repository, Scope, index_repository, module_names, source_layout

LIMITATIONS = [
    "Static dependencies indicate potential impact. Tests were not executed.",
    "Dynamic dispatch, runtime imports, nested functions, framework-generated routes and HTTP test clients may be missed.",
    "Risk scores are prioritization heuristics.",
]


def parse_function(source, validate=False):
    try:
        text = dedent(source)
        if validate:
            compile(text, "<proposed change>", "exec")
        tree = ast.parse(text)
    except (SyntaxError, ValueError, RecursionError) as exc:
        raise HTTPException(422, {
            "code": "INVALID_PYTHON",
            "message": f"Invalid Python at line {getattr(exc, 'lineno', None) or 1}: {getattr(exc, 'msg', str(exc))}",
            "line": getattr(exc, "lineno", None),
        }) from exc
    if len(tree.body) != 1 or not isinstance(tree.body[0], FUNCTION):
        raise HTTPException(422, "The edit must contain exactly one function definition.")
    return tree.body[0]


def ast_text(node):
    return ast.dump(node, include_attributes=False)


def body_features(statements):
    returns, calls = [], []

    class Visitor(ast.NodeVisitor):
        def visit_FunctionDef(self, node):
            return

        visit_AsyncFunctionDef = visit_FunctionDef
        visit_ClassDef = visit_FunctionDef
        visit_Lambda = visit_FunctionDef

        def visit_Return(self, node):
            returns.append(ast_text(node))
            self.generic_visit(node)

        def visit_Call(self, node):
            calls.append(ast.unparse(node.func))
            self.generic_visit(node)

    visitor = Visitor()
    for statement in statements:
        visitor.visit(statement)
    return returns, calls


def annotation(node):
    return ast_text(node.returns) if node.returns else None


def detect_change(before, after):
    original, edited = parse_function(before), parse_function(after, validate=True)
    if original.name != edited.name:
        raise HTTPException(422, "Keep the selected function's original name.")
    old_returns, old_calls = body_features(original.body)
    new_returns, new_calls = body_features(edited.body)
    same = ast_text(original) == ast_text(edited)
    if same:
        kind, severity = ("no_change" if before == after else "formatting_only"), 0
    elif type(original) is not type(edited) or ast_text(original.args) != ast_text(edited.args):
        kind, severity = "signature_changed", 25
    elif [ast_text(item) for item in original.decorator_list] != [ast_text(item) for item in edited.decorator_list]:
        kind, severity = "decorator_changed", 25
    elif old_returns != new_returns or annotation(original) != annotation(edited):
        kind, severity = "return_expression_changed", 20
    elif Counter(old_calls) != Counter(new_calls):
        kind, severity = "dependency_changed", 18
    else:
        kind, severity = "logic_changed", 15
    return {
        "type": kind, "severity": severity, "formatting_only": same and before != after,
        "added_calls": sorted((Counter(new_calls) - Counter(old_calls)).elements()),
        "removed_calls": sorted((Counter(old_calls) - Counter(new_calls)).elements()),
        "diff": "\n".join(difflib.unified_diff(before.splitlines(), after.splitlines(), "before", "after", lineterm="")),
    }


def score(distance, kind, fan_in, severity):
    if not distance:
        return 100
    criticality = {"endpoint": 15, "test": 10}.get(kind, 8)
    return min(100, max(10, 50 - 10 * distance) + severity + min(20, fan_in * 4) + criticality)


def traverse(repo, selected, severity):
    paths = {selected: None}
    queue = deque([selected])
    impacts = []
    while queue:
        node = queue.popleft()
        chain = [node]
        while paths[chain[-1]] is not None:
            chain.append(paths[chain[-1]])
        distance = len(chain) - 1
        symbol = repo.symbols[node]
        impacts.append({
            "node_id": node, "name": symbol.name, "file": symbol.file, "type": symbol.type,
            "distance": distance, "impact_type": "changed" if distance == 0 else "direct" if distance == 1 else "transitive",
            "risk_score": score(distance, symbol.type, repo.graph.in_degree(node), severity),
            "call_chain": chain,
        })
        for caller in sorted(repo.graph.predecessors(node)):
            if caller not in paths:
                paths[caller] = node
                queue.append(caller)
    return sorted(impacts, key=lambda item: (-item["risk_score"], item["distance"], item["node_id"]))


def analyze(repo: Repository, repo_id, function_id, after, supplied_before):
    symbol = repo.symbols.get(function_id)
    if symbol is None:
        raise HTTPException(404, "Function not found in this repository.")
    before = symbol.source_from(repo.files[symbol.file])
    if supplied_before is not None and supplied_before != before:
        raise HTTPException(409, "The original source does not match the repository. Reopen the function.")
    change = detect_change(before, after)
    return summarize(repo, repo_id, function_id, change)


def summarize(repo, repo_id, function_id, change):
    nodes = traverse(repo, function_id, change["severity"]) if change["severity"] else []
    callers = [item for item in nodes if item["distance"]]
    tests = [item["node_id"] for item in callers if item["type"] == "test"]
    total = sum(item.type == "test" for item in repo.symbols.values())
    modules = Counter(item["file"] for item in nodes)
    return {
        "repository_id": repo_id, "status": "complete", "changed_function": function_id,
        "change": change, "metrics": {
            "affected_nodes": len(callers),
            "direct_impacts": sum(item["distance"] == 1 for item in callers),
            "transitive_impacts": sum(item["distance"] > 1 for item in callers),
            "affected_modules": len(modules),
            "highest_risk": max((item["risk_score"] for item in callers), default=0),
        },
        "impacted_nodes": nodes, "affected_modules": dict(sorted(modules.items())),
        "tests": {
            "total_tests": total, "affected_tests": sorted(tests), "affected_test_count": len(tests),
            "selection_reduction_percent": round((1 - len(tests) / total) * 100, 2) if total else 0,
        },
        "ai_status": "not_requested", "explanations": [], "checklist": [], "warnings": LIMITATIONS,
    }


def prepare_addition(repo: Repository, file, code):
    path = PurePosixPath(file)
    if (not file or file != str(path) or path.is_absolute() or ".." in path.parts
            or "\\" in file or path.suffix != ".py"
            or (file not in repo.files and not all(part.isidentifier() for part in (*path.parts[:-1], path.stem)))):
        raise HTTPException(422, "Use a repository-relative Python path such as services/pricing.py.")

    proposed = dedent(code).strip()
    function = parse_function(proposed, validate=True)
    original = repo.files.get(file, "")
    layout = source_layout(repo.files)
    module, package = module_names(file, layout)
    if any(path != file and module_names(path, layout)[0] == module for path in repo.files):
        raise HTTPException(409, "This path conflicts with an existing Python module.")
    context = Scope()
    CollectScope(package, context).visit(ast.parse(original))
    if function.name in context.locals or function.name in context.imports:
        raise HTTPException(409, "This name already exists in the selected module. Edit the existing function or choose a new name.")
    prefix = original
    if prefix and not prefix.endswith("\n\n"):
        prefix += "\n" if prefix.endswith("\n") else "\n\n"
    combined = prefix + proposed + "\n"
    return function, original, combined, prefix.count("\n") + 1


def preview_addition(repo: Repository, file, code):
    _, _, combined, first_line = prepare_addition(repo, file, code)
    return {"file": file, "combined": combined, "first_line": first_line}


def analyze_addition(repo: Repository, repo_id, file, code):
    function, original, combined, first_line = prepare_addition(repo, file, code)
    snapshot = index_repository(repo.name, {**repo.files, file: combined}, src_layout=source_layout(repo.files))
    symbol = next((item for item in snapshot.symbols.values()
                   if item.file == file and item.name == function.name and item.line >= first_line), None)
    if symbol is None:
        raise HTTPException(409, "The proposed function could not be indexed in this module. Check for duplicate module paths.")

    _, calls = body_features(function.body)
    change = {
        "type": "function_added", "severity": 15, "formatting_only": False,
        "added_calls": sorted(set(calls)), "removed_calls": [],
        "diff": "\n".join(difflib.unified_diff(original.splitlines(), combined.splitlines(), file if file in repo.files else "/dev/null", file, lineterm="")),
    }
    result = summarize(snapshot, repo_id, symbol.id, change)
    result["tests"]["total_tests"] = sum(item.type == "test" for item in repo.symbols.values())
    total = result["tests"]["total_tests"]
    affected = result["tests"]["affected_test_count"]
    result["tests"]["selection_reduction_percent"] = round((1 - affected / total) * 100, 2) if total else 0
    result["added_function"] = asdict(symbol)
    result["dependencies"] = [asdict(snapshot.symbols[key]) for key in sorted(snapshot.graph.successors(symbol.id)) if key != symbol.id]
    result["new_edges"] = [
        {"source": start, "target": end, **metadata}
        for start, end, metadata in snapshot.graph.edges(data=True)
        if symbol.id in (start, end) and (start == symbol.id or start in repo.symbols)
        and (end == symbol.id or end in repo.symbols)
    ]
    result["warnings"] = [*LIMITATIONS, "The new function is a proposal. The uploaded repository has not been modified."]
    return result
