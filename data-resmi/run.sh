#!/bin/bash
cd ~/workspace/projects/muse-whatsapp-tools
export WA_PHONE=6283824496916 DATA_DIR=./data-resmi BOT_NAME=Keya MENU_THUMBNAIL=./data-resmi/menu-thumbnail.jpg MENU_LOCATION_NAME=Keya MENU_LOCATION_ADDRESS='Muse WA Tools' OWNER_NAME=Keika OWNER_NUMBERS=6285894697394,6283824496916 IGNORE_NUMBERS=6285890266273 OWN_NAMES=Keya,Muse OTHER_AI_NAMES=Qandy AI_BASE_URL=http://127.0.0.1:8095/v1 AI_MODEL=muse/keya BOT_PERSONA='santai gaul Gen Z kayak anak muda ngobrol di grup WA, pakai gw/lu, slang natural secukupnya, emoji seperlunya, jangan kaku jangan lebay'
export AI_API_KEY="$(cat ~/muse-bridge/bridge.key)"
exec node src/index.js
