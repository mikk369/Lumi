# Repository Guidelines

## Project Structure

The `babymonitor` workspace currently contains no application code, tests, or assets. When adding the first feature, follow the chosen framework's directory conventions. If the framework leaves the layout open, use `src/` for application code, `tests/` for automated tests, and `assets/` for static resources. Create directories only when they have content.

## Local Development

No build, run, or test commands are configured yet. When introducing a toolchain, add a root `README.md` with the required runtime version and commands to install dependencies, start the application, run tests, and build a release. Verify the instructions from a clean checkout before submitting the change.

## Coding Style and Naming

Use descriptive names that identify each module's responsibility. Follow the language's standard indentation and naming conventions. Configure a formatter and linter with the first source files, and document how to run both. Keep unrelated formatting changes out of feature patches.

## Testing

Choose a test framework compatible with the application stack. Follow its test discovery rules and name tests after observable behavior, such as `reconnects_after_connection_loss`. Include a regression test with each bug fix. For hardware-dependent changes, document the devices used, steps performed, and expected and observed results.

## Commits and Pull Requests

There is no Git history to establish a commit convention. Use short, imperative subjects such as `Add connection timeout handling`. Keep each commit focused on one change.

In each pull request, explain the change, link any related issue, and list the checks performed. Include screenshots for visible changes. Use synthetic data for examples and fixtures, and keep private recordings and device credentials out of version control.