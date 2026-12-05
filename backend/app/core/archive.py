import io
import re
import stat
import zipfile
from pathlib import PurePosixPath, PureWindowsPath

from fastapi import HTTPException

from .. import config

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", "__MACOSX", "site-packages"}


def read_archive(filename: str, stream) -> tuple[str, dict[str, bytes]]:
    if not filename.lower().endswith(".zip"):
        raise HTTPException(400, "Upload a Python repository as a ZIP archive.")
    data = stream.read(config.MAX_UPLOAD + 1)
    if len(data) > config.MAX_UPLOAD:
        raise HTTPException(413, "The ZIP exceeds the upload size limit.")

    sources = {}
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
            if len(entries) > 10000 or sum(entry.file_size for entry in entries) > config.MAX_UNCOMPRESSED:
                raise HTTPException(413, "The ZIP exceeds the expanded archive limits.")
            for entry in entries:
                path = PurePosixPath(entry.filename)
                mode = entry.external_attr >> 16
                if path.is_absolute() or ".." in path.parts or "\\" in entry.filename or PureWindowsPath(entry.filename).drive:
                    raise HTTPException(400, "The ZIP contains an unsafe path.")
                if stat.S_ISLNK(mode) or entry.flag_bits & 1:
                    raise HTTPException(400, "ZIP links and encrypted entries are unsupported.")
                if entry.is_dir() or path.suffix != ".py" or SKIP_DIRS.intersection(path.parts[:-1]):
                    continue
                if str(path) in sources:
                    raise HTTPException(400, "The ZIP contains duplicate Python paths.")
                if len(sources) >= config.MAX_FILES:
                    raise HTTPException(413, "The ZIP contains too many Python files.")
                with archive.open(entry) as source:
                    contents = source.read(entry.file_size + 1)
                    if len(contents) != entry.file_size:
                        raise HTTPException(400, "A ZIP entry has an invalid size.")
                    sources[str(path)] = contents
    except (zipfile.BadZipFile, NotImplementedError, OSError, RuntimeError, EOFError, ValueError) as exc:
        raise HTTPException(400, "Unable to read this ZIP archive.") from exc

    if not sources:
        raise HTTPException(400, "The ZIP contains no Python files.")
    name = re.split(r"[/\\]", filename)[-1][:-4] or "Python repository"
    roots = {PurePosixPath(path).parts[0] for path in sources}
    if len(roots) == 1 and all("/" in path for path in sources):
        root = next(iter(roots))
        if root + "/__init__.py" not in sources:
            sources = {path.split("/", 1)[1]: contents for path, contents in sources.items()}
    return name, sources
