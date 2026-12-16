#!/usr/bin/env bash
set -euo pipefail

# Lektio VPS 一键部署 / 更新脚本（支持 Ubuntu / Debian）
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

echo "==> [1/5] 检查 2GB Swap（防止小内存 VPS 构建 OOM）..."
if [ "$(swapon --show | wc -l)" -eq 0 ] && [ ! -f /swapfile ]; then
  if [ "$(id -u)" -eq 0 ]; then
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
    echo "    已自动创建并启用 2GB Swap。"
  else
    echo "    提示：当前非 root 用户，跳过自动创建 Swap（如内存 <= 2GB 建议先 sudo 执行一次）。"
  fi
else
  echo "    Swap 已就绪。"
fi

echo "==> [2/5] 检查 Docker & Docker Compose..."
if ! command -v docker >/dev/null 2>&1; then
  echo "    未检测到 Docker，请先安装 Docker：curl -fsSL https://get.docker.com | sh"
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "    未检测到 docker compose 插件，请安装 docker-compose-plugin。"
  exit 1
fi

echo "==> [3/5] 检查生产环境变量 (.env.production)..."
if [ ! -f ".env.production" ]; then
  cat > .env.production <<'EOF'
# 必填：Supabase 云端配置
NEXT_PUBLIC_SUPABASE_URL=https://dmgfgabeofileegxahip.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=请替换为你的_SUPABASE_ANON_KEY

# 可选：访问地址（无域名保持 :80 用 IP 访问；有域名改为例如 lektio.example.com 自动开启 HTTPS）
SITE_ADDRESS=:80

# 可选：服务器端默认 AI 查词配置（也可直接在网页设置里 BYOK）
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_MODEL=gemini-2.5-flash
AI_API_KEY=
EOF
  echo "    已生成模板文件 $APP_DIR/.env.production"
  echo "    请先编辑填好 NEXT_PUBLIC_SUPABASE_ANON_KEY 后再重新运行本脚本！"
  exit 1
fi

if grep -q "请替换为你的" .env.production; then
  echo "    错误：请先在 $APP_DIR/.env.production 中填写真实的 NEXT_PUBLIC_SUPABASE_ANON_KEY！"
  exit 1
fi

echo "==> [4/5] 拉取最新代码（如在 Git 仓库中）..."
if [ -d ".git" ]; then
  git pull --ff-only || echo "    警告：git pull 跳过（可能有本地修改），继续使用当前目录代码构建。"
fi

echo "==> [5/5] 构建并启动 Lektio + Caddy 容器..."
docker compose --env-file .env.production up -d --build --remove-orphans
docker image prune -f >/dev/null 2>&1 || true

echo ""
echo "=========================================="
echo " ✅ Lektio 部署完成！"
SITE_ADDR=$(grep -E '^SITE_ADDRESS=' .env.production | cut -d= -f2- || echo ":80")
if [ "$SITE_ADDR" = ":80" ] || [ -z "$SITE_ADDR" ]; then
  echo " 访问地址：http://你的VPS公网IP"
else
  echo " 访问地址：https://${SITE_ADDR}"
fi
echo " 查看日志：docker compose logs -f lektio"
echo " 以后更新：cd $APP_DIR && bash deploy/vps-deploy.sh"
echo "=========================================="
