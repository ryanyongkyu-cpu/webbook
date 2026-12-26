const $ = id => document.getElementById(id);
const SIZES = [17, 19, 22, 25];

let book = null;      // { id, name, text }
let chapters = [];
let index = 0;
let driveBooks = [];
let savedIds = new Set();

const titleOf = name => name.replace(/\.txt$/i, '');
const setStatus = msg => { $('status').textContent = msg; };

// localStorage를 쓸 수 없는 환경에서도 읽기는 되도록 감싼다.
const pref = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
};

function button(label, className, onClick) {
  const el = document.createElement('button');
  el.textContent = label;
  el.className = className;
  el.addEventListener('click', onClick);
  return el;
}

function row(name, onOpen, side) {
  const li = document.createElement('li');
  li.append(button(titleOf(name), 'title', onOpen), side);
  return li;
}

// 실패를 화면에 알려 주는 실행기
async function attempt(message, task) {
  setStatus(message);
  try {
    await task();
    setStatus('');
  } catch (err) {
    setStatus(err.message || String(err));
  }
}

async function renderLibrary() {
  let saved = [];
  try {
    saved = await Offline.list();
  } catch {
    setStatus('이 브라우저에서는 기기 저장을 사용할 수 없습니다.');
  }
  savedIds = new Set(saved.map(b => b.id));

  $('offline-section').hidden = !saved.length;
  $('offline-list').replaceChildren(...saved.map(b =>
    row(b.name, () => openBook(b), button('삭제', 'side', async () => {
      if (!confirm(`'${titleOf(b.name)}'을(를) 이 기기에서 삭제할까요?`)) return;
      await Offline.remove(b.id);
      renderLibrary();
    }))
  ));

  $('drive-list').replaceChildren(...driveBooks.map(file => {
    const done = savedIds.has(file.id);
    const save = button(done ? '저장됨' : '저장', 'side', () => attempt('저장하는 중…', async () => {
      await Offline.save(await fetchBook(file));
      await renderLibrary();
    }));
    save.disabled = done;
    return row(file.name, () => attempt('책을 불러오는 중…', async () => {
      const local = savedIds.has(file.id) && await Offline.get(file.id);
      // 드라이브에서 원문이 바뀌었으면 새로 받는다.
      if (local && local.modifiedTime === file.modifiedTime) return openBook(local);
      const fresh = await fetchBook(file);
      if (local) await Offline.save(fresh);
      openBook(fresh);
    }), save);
  }));
}

async function fetchBook(file) {
  await Drive.connect();
  const text = decodeText(await Drive.download(file.id));
  return { id: file.id, name: file.name, modifiedTime: file.modifiedTime, text };
}

function openBook(next) {
  book = next;
  chapters = parseChapters(book.text);
  $('chapters').replaceChildren(...chapters.map((c, i) => new Option(c.title, i)));
  let pos = null;
  try { pos = JSON.parse(pref.get('pos:' + book.id)); } catch {}
  $('library').hidden = true;
  $('reader').hidden = false;
  document.title = titleOf(book.name);
  history.pushState({ reading: true }, '');
  showChapter(pos?.chapter || 0, pos?.ratio || 0);
}

function showChapter(i, ratio = 0) {
  index = Math.max(0, Math.min(i, chapters.length - 1));
  const chapter = chapters[index];
  const heading = document.createElement('h2');
  heading.textContent = chapter.title;
  $('content').replaceChildren(heading, ...chapter.lines.map(line => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
  $('chapters').value = index;
  $('prev').disabled = index === 0;
  $('next').disabled = index === chapters.length - 1;
  $('progress').textContent = `${index + 1} / ${chapters.length}`;
  scrollTo(0, ratio * (document.documentElement.scrollHeight - innerHeight));
  savePosition();
}

function savePosition() {
  if (!book || $('reader').hidden) return;
  const max = document.documentElement.scrollHeight - innerHeight;
  pref.set('pos:' + book.id, JSON.stringify({ chapter: index, ratio: max > 0 ? scrollY / max : 0 }));
}

function closeBook() {
  savePosition();
  book = null;
  $('reader').hidden = true;
  $('library').hidden = false;
  document.title = '내 서재';
  scrollTo(0, 0);
}

function applySize(size) {
  document.documentElement.style.setProperty('--reading-size', size + 'px');
  pref.set('size', size);
}

$('connect').addEventListener('click', () => attempt('드라이브에 연결하는 중…', async () => {
  await Drive.connect();
  driveBooks = await Drive.listBooks();
  $('drive-section').hidden = false;
  $('connect').textContent = '새로고침';
  await renderLibrary();
  if (!driveBooks.length) throw new Error(`'${CONFIG.folderName}' 폴더에 .txt 파일이 없습니다.`);
}));

$('file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  await attempt('파일을 여는 중…', async () => {
    const opened = {
      id: `file:${file.name}:${file.size}`,
      name: file.name,
      text: decodeText(await file.arrayBuffer()),
    };
    await Offline.save(opened).catch(() => {});
    await renderLibrary();
    openBook(opened);
  });
});

$('back').addEventListener('click', () => history.back());
addEventListener('popstate', () => { if (book) closeBook(); });
$('prev').addEventListener('click', () => showChapter(index - 1));
$('next').addEventListener('click', () => showChapter(index + 1));
$('chapters').addEventListener('change', e => showChapter(Number(e.target.value)));
$('size').addEventListener('click', () => {
  const current = Number(pref.get('size')) || 19;
  applySize(SIZES[(SIZES.indexOf(current) + 1) % SIZES.length]);
});
addEventListener('keydown', e => {
  if (!book || e.target.tagName === 'SELECT' || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowLeft' && index > 0) showChapter(index - 1);
  if (e.key === 'ArrowRight' && index < chapters.length - 1) showChapter(index + 1);
});

let scrollTimer;
addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(savePosition, 200);
}, { passive: true });

applySize(Number(pref.get('size')) || 19);
Drive.prepare();
renderLibrary();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
