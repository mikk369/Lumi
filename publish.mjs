import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { join } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const git = (...args) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["inherit", "pipe", "inherit"],
  }).trim();
function check(condition, message) {
  if (!condition) throw Error(message);
}
function verifyLocal(head, target) {
  check(
    git("branch", "--show-current") === "master",
    "Switch to master first.",
  );
  check(
    git("rev-parse", "HEAD") === head,
    "The local branch changed. Retry after reviewing it.",
  );
  check(
    !git("diff", "--cached", "--name-only"),
    "Staged files found. Commit or unstage them first.",
  );
  git("merge-base", "--is-ancestor", head, target);
  for (const line of git("ls-tree", "-r", target).split("\n")) {
    const [info, path] = line.split("\t");
    const [mode, type, oid] = info.split(" ");
    check(
      type === "blob" &&
        mode === "100644" &&
        /^[\w.\/-]+$/.test(path) &&
        !path.includes(".."),
      "Unexpected bundle entry.",
    );
    check(
      existsSync(join(root, path)) &&
        git("hash-object", "--path=" + path, "--", path) === oid,
      "Workspace differs from the release at " +
        path +
        ". No files overwritten.",
    );
  }
}
try {
  const head = git("rev-parse", "HEAD");
  git("bundle", "verify", "Lumi.bundle");
  git("fetch", "--no-tags", "./Lumi.bundle", "refs/heads/master");
  const target = git("rev-parse", "FETCH_HEAD");
  verifyLocal(head, target);
  console.log("Publishing " + target.slice(0, 7) + " to origin/master");
  git("push", "origin", target + ":refs/heads/master");
  // Only advance the index and branch when all release files already match.
  verifyLocal(head, target);
  if (head !== target) git("reset", "--mixed", target);
  console.log("Published. Local master is at " + target.slice(0, 7));
} catch (error) {
  console.error("Publish stopped. " + error.message);
  process.exitCode = 1;
}
