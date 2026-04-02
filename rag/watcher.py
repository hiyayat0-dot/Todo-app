"""
File watcher for the todo-app project.
Uses watchdog to monitor file changes and auto-reindex.
2-second debounce to prevent hammering Ollama on rapid saves.
"""
import os
import sys
import time
import threading
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler, FileSystemEvent
from indexer import index_file, remove_indexed_file
from embedder import check_ollama
from config import PROJECT_ROOT, INDEX_EXTENSIONS, SKIP_DIRS, SKIP_FILES, DEBOUNCE_SECONDS


class _DebouncedHandler(FileSystemEventHandler):
    """Handles file events with debouncing per file."""

    def __init__(self):
        super().__init__()
        self._timers: dict[str, threading.Timer] = {}
        self._lock = threading.Lock()

    def _should_handle(self, path: str) -> bool:
        """Check if this file should trigger reindexing."""
        _, ext = os.path.splitext(path)
        if ext not in INDEX_EXTENSIONS:
            return False
        basename = os.path.basename(path)
        if basename in SKIP_FILES:
            return False
        # Check if any parent directory is in skip list
        parts = path.split(os.sep)
        for part in parts:
            if part in SKIP_DIRS:
                return False
        return True

    def _debounced_action(self, file_path: str, action: str):
        """Schedule a debounced reindex/remove action."""
        with self._lock:
            if file_path in self._timers:
                self._timers[file_path].cancel()

            def do_action():
                with self._lock:
                    self._timers.pop(file_path, None)
                try:
                    if action == "remove":
                        print(f"  [removed] {os.path.relpath(file_path, PROJECT_ROOT)}")
                        remove_indexed_file(file_path)
                    else:
                        rel = os.path.relpath(file_path, PROJECT_ROOT)
                        n = index_file(file_path)
                        print(f"  [reindexed] {rel} -> {n} chunks")
                except Exception as e:
                    print(f"  [error] {file_path}: {e}")

            timer = threading.Timer(DEBOUNCE_SECONDS, do_action)
            self._timers[file_path] = timer
            timer.start()

    def on_created(self, event: FileSystemEvent):
        if not event.is_directory and self._should_handle(event.src_path):
            self._debounced_action(event.src_path, "reindex")

    def on_modified(self, event: FileSystemEvent):
        if not event.is_directory and self._should_handle(event.src_path):
            self._debounced_action(event.src_path, "reindex")

    def on_deleted(self, event: FileSystemEvent):
        if not event.is_directory and self._should_handle(event.src_path):
            self._debounced_action(event.src_path, "remove")

    def on_moved(self, event: FileSystemEvent):
        if not event.is_directory:
            if self._should_handle(event.src_path):
                self._debounced_action(event.src_path, "remove")
            if self._should_handle(event.dest_path):
                self._debounced_action(event.dest_path, "reindex")


def start_watcher(blocking: bool = True):
    """Start watching the project directory for changes."""
    handler = _DebouncedHandler()
    observer = Observer()
    observer.schedule(handler, PROJECT_ROOT, recursive=True)
    observer.start()
    print(f"Watching {PROJECT_ROOT} for changes (debounce={DEBOUNCE_SECONDS}s)")

    if blocking:
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            observer.stop()
            print("\nWatcher stopped.")
        observer.join()
    else:
        return observer


if __name__ == "__main__":
    if not check_ollama():
        print("ERROR: Ollama is not running.")
        sys.exit(1)
    start_watcher()
