#!/bin/bash
cd "$(dirname "$0")"
echo "🚀 正在启动 LivePlan AI · 字节本地生活 KA 奥莱直播规划办公台..."
echo "👉 请在浏览器打开：http://localhost:8765"
python3 -m http.server 8765
