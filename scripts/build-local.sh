#!/usr/bin/env bash
# 本地打包并安装到 /Applications（仅 macOS）。
#
# 用钥匙串里的自签名证书签名，签名身份在多次打包之间保持不变，
# 这样「输入监控」授权不会因为重新打包而失效。
# 证书名可用 BELLE_SIGNING_IDENTITY 覆盖；找不到证书时退回 ad-hoc 签名。
set -euo pipefail
cd "$(dirname "$0")/.."

IDENTITY="${BELLE_SIGNING_IDENTITY:-Belle Clack Local Signing}"
if security find-identity -p codesigning | grep -q "\"$IDENTITY\""; then
  export APPLE_SIGNING_IDENTITY="$IDENTITY"
  echo "使用证书签名：$IDENTITY"
else
  echo "未找到证书「$IDENTITY」，使用 ad-hoc 签名（每次打包后需重新授权输入监控）"
fi

# 生成更新包签名需要私钥；没有私钥时跳过更新包
if [[ -f "$HOME/.tauri/belle-clack.key" ]]; then
  export TAURI_SIGNING_PRIVATE_KEY="$(cat "$HOME/.tauri/belle-clack.key")"
  export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}"
fi

npm run tauri build -- --bundles app

APP="src-tauri/target/release/bundle/macos/Belle Clack.app"
pkill -x belle-clack || true
sleep 1
rm -rf "/Applications/Belle Clack.app"
cp -R "$APP" /Applications/
codesign -dvv "/Applications/Belle Clack.app" 2>&1 | grep -E "^Authority|^Identifier" || true
open "/Applications/Belle Clack.app" --args --open-settings
echo "已安装并启动 /Applications/Belle Clack.app"
