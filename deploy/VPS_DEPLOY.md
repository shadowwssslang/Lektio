# Lektio VPS 一键部署手册

适用于任意海外 Ubuntu / Debian VPS（建议 1核 2G 起步）。

## 首次上线（3 步搞定）

### 1. 登录 VPS 并安装 Docker + Git（如果还没装）
```bash
apt update && apt install -y git curl
curl -fsSL https://get.docker.com | sh
```

### 2. 拉取仓库并初始化配置
```bash
git clone https://github.com/shadowwssslang/Lektio.git /opt/lektio
cd /opt/lektio
bash deploy/vps-deploy.sh
```
首次运行会自动创建 2GB Swap 并生成 `.env.production` 模板。

### 3. 填入 Supabase 密钥并启动
```bash
nano /opt/lektio/.env.production
```
把 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 填好（如有域名，将 `SITE_ADDRESS` 改为你的域名如 `lektio.yourdomain.com`，并把域名 A 记录解析到 VPS IP，Caddy 会自动申请免费 HTTPS 证书；没有域名保持 `:80` 即可用 `http://VPS_IP` 访问）。

保存后再次执行：
```bash
bash deploy/vps-deploy.sh
```

---

## 日常更新代码（1 条命令）
本地改完代码 `git push` 后，在 VPS 执行：
```bash
cd /opt/lektio && bash deploy/vps-deploy.sh
```

## 常用运维命令
* 查看实时日志：`docker compose logs -f lektio`
* 重启服务：`docker compose restart`
* 停止服务：`docker compose down`
