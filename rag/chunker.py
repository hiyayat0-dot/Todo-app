"""
Code-aware tiered chunker for TypeScript/TSX/JS files.

Tiered strategy (adapted from Obsidian RAG):
  Tier 1 (< 10KB): Split by top-level constructs (functions, classes, exports)
  Tier 2 (10-30KB): Split by constructs, then subdivide large blocks
  Tier 3 (> 30KB): Constructs -> subdivide -> sliding window fallback

Each chunk carries rich metadata:
  - source_file: relative path from project root
  - file_type: extension (.ts, .tsx, etc.)
  - section: function/class/export name if identifiable
  - chunk_index: position within the file
"""
import os
import re
from dataclasses import dataclass, field
from config import (
    TIER1_MAX, TIER2_MAX, TIER3_SLIDING_WINDOW, TIER3_OVERLAP,
    MIN_CHUNK_LENGTH, MAX_CHUNK_LENGTH, PROJECT_ROOT,
)


@dataclass
class Chunk:
    text: str
    metadata: dict = field(default_factory=dict)


# Patterns to detect top-level constructs in TS/JS/TSX
_CONSTRUCT_PATTERNS = [
    # export default function / export function
    re.compile(r"^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+\w+", re.MULTILINE),
    # const/let/var Name = () => | function(
    re.compile(r"^(?:export\s+(?:default\s+)?)?(?:const|let|var)\s+\w+\s*=\s*(?:async\s*)?\(", re.MULTILINE),
    # class Name
    re.compile(r"^(?:export\s+(?:default\s+)?)?class\s+\w+", re.MULTILINE),
    # interface / type
    re.compile(r"^(?:export\s+)?(?:interface|type)\s+\w+", re.MULTILINE),
    # export { ... }
    re.compile(r"^export\s*\{", re.MULTILINE),
]

# Pattern to extract a construct name for metadata
_NAME_PATTERN = re.compile(
    r"(?:function|class|interface|type|const|let|var)\s+(\w+)"
)


def _find_construct_boundaries(text: str) -> list[int]:
    """Find line offsets where top-level constructs begin."""
    positions = set()
    for pattern in _CONSTRUCT_PATTERNS:
        for match in pattern.finditer(text):
            positions.add(match.start())
    return sorted(positions)


def _extract_section_name(text: str) -> str:
    """Try to extract a meaningful name from a chunk's first line."""
    first_line = text.strip().split("\n")[0]
    m = _NAME_PATTERN.search(first_line)
    return m.group(1) if m else ""


def _sliding_window(text: str, window: int, overlap: int) -> list[str]:
    """Split text into overlapping windows."""
    chunks = []
    start = 0
    while start < len(text):
        end = start + window
        chunks.append(text[start:end])
        start += window - overlap
    return chunks


def _make_metadata(file_path: str, section: str, chunk_index: int) -> dict:
    """Build metadata dict for a chunk."""
    rel_path = os.path.relpath(file_path, PROJECT_ROOT)
    _, ext = os.path.splitext(file_path)
    folder = os.path.dirname(rel_path)
    return {
        "source_file": rel_path,
        "file_type": ext,
        "folder": folder,
        "section": section,
        "chunk_index": chunk_index,
    }


def _enforce_max_length(chunks: list[Chunk], file_path: str) -> list[Chunk]:
    """Split any chunks that exceed MAX_CHUNK_LENGTH using sliding window."""
    result = []
    for chunk in chunks:
        if len(chunk.text) <= MAX_CHUNK_LENGTH:
            result.append(chunk)
        else:
            windows = _sliding_window(chunk.text, MAX_CHUNK_LENGTH, TIER3_OVERLAP)
            for win_text in windows:
                if len(win_text.strip()) >= MIN_CHUNK_LENGTH:
                    section = chunk.metadata.get("section", "")
                    meta = _make_metadata(file_path, section, len(result))
                    result.append(Chunk(text=win_text.strip(), metadata=meta))
    return result


def chunk_file(file_path: str) -> list[Chunk]:
    """Chunk a single file using the tiered strategy."""
    try:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()
    except (OSError, UnicodeDecodeError):
        return []

    if not content.strip():
        return []

    file_size = len(content.encode("utf-8"))

    if file_size < TIER1_MAX:
        chunks = _tier1_chunk(content, file_path)
    elif file_size < TIER2_MAX:
        chunks = _tier2_chunk(content, file_path)
    else:
        chunks = _tier3_chunk(content, file_path)

    # Post-process: force-split any chunks exceeding MAX_CHUNK_LENGTH
    chunks = _enforce_max_length(chunks, file_path)

    # Prepend file context to each chunk for better embedding quality
    rel_path = os.path.relpath(file_path, PROJECT_ROOT)
    for chunk in chunks:
        section = chunk.metadata.get("section", "")
        prefix = f"File: {rel_path}"
        if section:
            prefix += f" | {section}"
        chunk.text = f"{prefix}\n\n{chunk.text}"

    return chunks


def _tier1_chunk(content: str, file_path: str) -> list[Chunk]:
    """Tier 1: Split by top-level constructs only. Small files."""
    boundaries = _find_construct_boundaries(content)

    if not boundaries:
        # No constructs found — treat entire file as one chunk
        section = _extract_section_name(content)
        meta = _make_metadata(file_path, section, 0)
        return [Chunk(text=content.strip(), metadata=meta)]

    chunks = []
    # Add any content before the first construct
    if boundaries[0] > 0:
        preamble = content[:boundaries[0]].strip()
        if len(preamble) >= MIN_CHUNK_LENGTH:
            meta = _make_metadata(file_path, "imports", 0)
            chunks.append(Chunk(text=preamble, metadata=meta))

    for i, start in enumerate(boundaries):
        end = boundaries[i + 1] if i + 1 < len(boundaries) else len(content)
        text = content[start:end].strip()
        if len(text) >= MIN_CHUNK_LENGTH:
            section = _extract_section_name(text)
            meta = _make_metadata(file_path, section, len(chunks))
            chunks.append(Chunk(text=text, metadata=meta))

    return chunks


def _tier2_chunk(content: str, file_path: str) -> list[Chunk]:
    """Tier 2: Split by constructs, then subdivide large blocks (>1500 chars)."""
    tier1_chunks = _tier1_chunk(content, file_path)
    result = []

    for chunk in tier1_chunks:
        if len(chunk.text) <= 1500:
            result.append(chunk)
        else:
            # Subdivide large chunks by blank lines or indentation breaks
            sub_parts = re.split(r"\n\s*\n", chunk.text)
            accumulated = ""
            for part in sub_parts:
                if len(accumulated) + len(part) > 1500 and accumulated:
                    section = _extract_section_name(accumulated)
                    meta = _make_metadata(file_path, section, len(result))
                    result.append(Chunk(text=accumulated.strip(), metadata=meta))
                    accumulated = part
                else:
                    accumulated = accumulated + "\n\n" + part if accumulated else part

            if accumulated.strip() and len(accumulated.strip()) >= MIN_CHUNK_LENGTH:
                section = _extract_section_name(accumulated)
                meta = _make_metadata(file_path, section, len(result))
                result.append(Chunk(text=accumulated.strip(), metadata=meta))

    return result


def _tier3_chunk(content: str, file_path: str) -> list[Chunk]:
    """Tier 3: Constructs -> subdivide -> sliding window for very large files."""
    tier2_chunks = _tier2_chunk(content, file_path)
    result = []

    for chunk in tier2_chunks:
        if len(chunk.text) <= TIER3_SLIDING_WINDOW:
            result.append(chunk)
        else:
            # Apply sliding window to oversized chunks
            windows = _sliding_window(
                chunk.text, TIER3_SLIDING_WINDOW, TIER3_OVERLAP
            )
            for win_text in windows:
                if len(win_text.strip()) >= MIN_CHUNK_LENGTH:
                    section = chunk.metadata.get("section", "")
                    meta = _make_metadata(file_path, section, len(result))
                    result.append(Chunk(text=win_text.strip(), metadata=meta))

    return result
