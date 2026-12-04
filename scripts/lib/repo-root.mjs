// Why this file exists: twelve validators took the repository root from `process.cwd()` and a handful
// more rebuilt it from `import.meta.url` or `import.meta.dirname`, each with its own number of `..`.
// A script run from another directory then scanned that directory and checked nothing. The root is
// derived once, from where this file lives, so every script finds the repository from anywhere.
import path from "node:path";

/** The absolute path of the repository root (the directory holding package.json), without trailing slash. */
export const repositoryRoot = path.resolve(import.meta.dirname, "..", "..");

/** `path.join(repositoryRoot, ...segments)`. */
export function fromRepositoryRoot(...segments) {
  return path.join(repositoryRoot, ...segments);
}

/**
 * `file` with "/" as separator. Allowlists, vocabularies and messages in the validators are written with
 * "/", while `path.relative` and `path.join` answer with "\" on Windows; every comparison with such a
 * list goes through here. On a platform whose separator already is "/" this returns `file` unchanged.
 */
export function toPosixPath(file) {
  return path.sep === "/" ? file : file.split(path.sep).join("/");
}

/** `path.relative(repositoryRoot, file)` with "/" as separator (see `toPosixPath`). */
export function repositoryRelative(file) {
  return toPosixPath(path.relative(repositoryRoot, file));
}
