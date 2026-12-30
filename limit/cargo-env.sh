# Source from .lab/limit to isolate compiler, crates and build products.
export HOME="$PWD/home" CARGO_HOME="$PWD/cargo" RUSTUP_HOME="$PWD/rustup"
export PATH="$PWD/cargo/bin:$PATH" CARGO_BUILD_JOBS=3 CARGO_TARGET_DIR="$PWD/target"
mkdir -p "$HOME"
