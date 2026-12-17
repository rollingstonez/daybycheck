#!/bin/bash
# Vercel 빌드 건너뛰기 판단 (vercel.json 의 ignoreCommand 가 부른다)
#   exit 0 = 빌드 건너뜀 / exit 1 = 빌드 진행
# 목적: 빌드 요금 절감. 애매하면 항상 빌드한다(건너뛰어서 사이트가 안 바뀌는 사고 방지).

# 1) AI 작업용 브랜치는 미리보기 빌드를 하지 않는다 (main 에 합쳐지면 그때 빌드)
case "$VERCEL_GIT_COMMIT_REF" in
  claude/*|codex/*|ccr-*) echo "작업용 브랜치 — 빌드 건너뜀"; exit 0 ;;
esac

# 2) 마지막으로 배포된 커밋 이후 사이트와 무관한 파일만 바뀌었으면 건너뛴다
prev="$VERCEL_GIT_PREVIOUS_SHA"
[ -z "$prev" ] && exit 1
git cat-file -e "$prev^{commit}" 2>/dev/null || exit 1
changed=$(git -c core.quotepath=false diff --name-only "$prev" HEAD) || exit 1
[ -z "$changed" ] && exit 1

# 사이트 화면·기능과 무관한 파일 (경로는 저장소 맨 위 기준)
# 맨 위 폴더의 .md, 개발 도구 설정, 시트 스크립트·시험용 폴더(사이트 빌드에 안 들어감)
skip='^[^/]+\.md$|^\.claude/|^(mock|apps-script)/'
if echo "$changed" | grep -qvE "$skip"; then
  exit 1
fi
echo "사이트와 무관한 변경 — 빌드 건너뜀"
exit 0
