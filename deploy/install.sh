#!/usr/bin/env bash
# Installation de Ferty sur Ubuntu 24.04. Usage : sudo bash install.sh MON-DOMAINE
set -euo pipefail
DOMAIN="${1:?Indiquez le domaine, ex : 1-2-3-4.sslip.io}"
APP=/opt/ferty

# 1. Mémoire de secours (2 Go de RAM sont justes pour compiler)
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# 2. Logiciels
apt-get update -y
apt-get install -y curl git nginx ufw certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

# 3. Pare-feu : SSH, HTTP, HTTPS seulement
SSHP=$(ss -tlnp 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]}' | sort -u | head -1)
ufw allow "${SSHP:-22}/tcp"; ufw allow 22022/tcp; ufw allow 22/tcp
ufw allow 'Nginx Full' && ufw --force enable

# 4. Code
id ferty >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin ferty
if [ -d "$APP/.git" ]; then git -C "$APP" fetch -q && git -C "$APP" reset -q --hard origin/fix/production
else git clone -q -b fix/production https://github.com/atanganajeanluc-max/Ferty "$APP"; fi
chown -R ferty:ferty "$APP"

# 5. Fichier de configuration (rempli par vous, jamais publié)
if [ ! -f "$APP/.env" ]; then
  cp "$APP/.env.example" "$APP/.env"
  chmod 600 "$APP/.env"; chown ferty:ferty "$APP/.env"
  echo "ÉTAPE MANUELLE : remplissez $APP/.env (nano $APP/.env), puis relancez ce script."
  exit 0
fi

# 6. Compilation (les variables VITE_* sont lues ici)
cd "$APP"
sudo -u ferty bash -c "set -a; . ./.env; set +a; npm ci --include=dev --no-audit --no-fund && npm run build"

# 7. Service qui redémarre tout seul
cat > /etc/systemd/system/ferty.service <<EOF
[Unit]
Description=Ferty
After=network.target
[Service]
User=ferty
WorkingDirectory=$APP
EnvironmentFile=$APP/.env
Environment=PORT=3000
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable --now ferty && systemctl restart ferty

# 8. Nginx + HTTPS
cat > /etc/nginx/sites-available/ferty <<EOF
server {
  listen 80;
  server_name $DOMAIN;
  client_max_body_size 5m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
  }
}
EOF
ln -sf /etc/nginx/sites-available/ferty /etc/nginx/sites-enabled/ferty
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
echo "Terminé. Testez : https://$DOMAIN/api/health"
