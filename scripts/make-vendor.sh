#!/bin/sh
# 브라우저가 쓰는 SDK 두 개를 버전을 묶어 번들로 만들어요. 실행 중에 CDN 에서 코드를 받지 않게 (공급망·앱인토스 규정)
# 버전을 바꾸면 파일 이름과 index.html 의 SB_URL·SDK_URL 도 같이 바꿔요.
set -e
SB=2.121.0; GN=3.12.0
D=$(mktemp -d)
cd "$D"
npm init -y >/dev/null
npm install --no-audit --no-fund "@supabase/supabase-js@$SB" "@google/genai@$GN" esbuild@0.24.2 >/dev/null
echo "export { createClient } from '@supabase/supabase-js';" > sb.js
echo "export * from '@google/genai';" > gn.js
npx esbuild sb.js --bundle --format=esm --platform=browser --minify --outfile=out/supabase.js
npx esbuild gn.js --bundle --format=esm --platform=browser --minify --outfile=out/genai.js
cd - >/dev/null
cp "$D/out/supabase.js" "assets/vendor/supabase-$SB.js"
cp "$D/out/genai.js" "assets/vendor/genai-$GN.js"
echo "assets/vendor 에 만들었어요"
