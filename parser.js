// 텍스트 파일 디코딩과 챕터 분리

// UTF-8, UTF-16(BOM), CP949(EUC-KR) 순으로 판별한다.
function decodeText(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

const HEADING = new RegExp(
  '^(?:' +
    '#{1,3}\\s+\\S.*' +
    '|제\\s*[0-9０-９일이삼사오육칠팔구십백천]+\\s*[장화부편](?:$|[\\s.:\\-—\\[(<].*)' +
    '|[0-9]+\\s*[장화](?:$|[.:\\-—\\[(<].*|\\s.{0,30})' +
    '|(?:chapter|part)\\s+(?:[0-9]+|[ivxlc]+)(?:$|[\\s.:\\-—].*)' +
    '|(?:프롤로그|에필로그|서장|종장|머리말|작가의 말|prologue|epilogue)(?:$|\\s*[.:\\-—].*)' +
  ')$',
  'i'
);

const CHUNK = 5000; // 챕터 표시가 없는 책은 이 글자 수 단위로 나눈다.

// 반환: [{ title, lines: [문단, ...] }]
function parseChapters(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).map(l => l.trim()).filter(Boolean);
  const chapters = [];
  let current = null;
  let found = false;

  for (const line of lines) {
    if (line.length <= 60 && HEADING.test(line)) {
      found = true;
      current = { title: line.replace(/^#+\s*/, ''), lines: [] };
      chapters.push(current);
    } else {
      if (!current) {
        current = { title: '시작', lines: [] };
        chapters.push(current);
      }
      current.lines.push(line);
    }
  }

  if (found) return chapters;

  const parts = [];
  let size = 0;
  for (const line of lines) {
    if (!parts.length || size >= CHUNK) {
      parts.push({ title: `${parts.length + 1}쪽`, lines: [] });
      size = 0;
    }
    parts[parts.length - 1].lines.push(line);
    size += line.length;
  }
  return parts.length ? parts : [{ title: '빈 파일', lines: [] }];
}
