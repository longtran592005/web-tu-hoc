#!/bin/sh
set -e

# Đọc INTERNAL_API_URL từ biến môi trường lúc chạy và cập nhật rewrite rules của Next.js
if [ -n "$INTERNAL_API_URL" ]; then
  node -e "
    const fs = require('fs');
    const target = process.env.INTERNAL_API_URL.replace(/\/$/, '');
    ['.next/routes-manifest.json', '.next/required-server-files.json'].forEach(file => {
      if (fs.existsSync(file)) {
        let content = fs.readFileSync(file, 'utf8');
        content = content.replace(/http:\/\/localhost:8080/g, target);
        content = content.replace(/http:\/\/api:8080/g, target);
        fs.writeFileSync(file, content, 'utf8');
      }
    });
  "
fi

exec "$@"
