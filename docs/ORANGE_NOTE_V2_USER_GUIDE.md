# Orange Note V2 · Mandy 운영 가이드

## 매일 학습

1. 운영 출시 전에는 [Vercel Preview](https://orange-notebook-git-feature-orange-note-v2-smmhk.vercel.app/?v2=1)에 로그인한다. 출시 승인 후 원래 운영 주소의 `/?v2=1`을 사용한다.
2. **Learn**에서 영한 검색 또는 필터로 표현을 고른다. **Done**에서 완료한 표현을 다시 학습하거나 마지막 변경을 실행 취소할 수 있다.
3. **Speak**의 승인 카드 65장은 AI 설정이 활성화된 경우 녹음 → 재생 → 전사 확인·수정 → 영어 피드백 순으로 연습한다. 필요하면 **한국어 설명**을 연다. 학습 전용 4,446장은 자동 복습·오렌지 지급 대상에서 제외된다.
4. **Review**에서 오늘 복습을, **더 보기 → 학습 통계**에서 학습 진도와 V1·V2 오렌지를 확인한다. 기록은 기기와 브라우저 프로필별로 저장된다. [브라우저 저장소의 origin 범위](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology)

## 승인 후 출시 전 V1 안전 백업

현재 V1 화면에는 JSON 백업 버튼이 없다. 다음은 Mandy가 승인한 뒤 원래 운영 주소와 기존 학습 브라우저 프로필에서만 실행하는 절차다. 기록이 있는 기기마다 반복한다. 학습을 멈추고 같은 사이트의 다른 탭을 닫는다. 백업에는 음성과 발화가 포함되므로 개인 저장소에 보관한다.

1. 운영 V1을 Chrome에서 열고 개발자 도구의 **Sources → Snippets**에 아래 JavaScript를 저장해 실행한다. 읽기 전용 조회와 로컬 파일 다운로드를 수행한다.
2. 다운로드한 파일은 아래 PowerShell로 검증한다. 녹음·진도 수와 607 fallback 포함 여부를 기록하고 파일을 보관한다. 이 보관본은 장애 시 비교·복구를 위한 자료다. 앱의 V1 가져오기는 출시 뒤 설정에서 생성한 자체 검증 파일을 사용한다.

```javascript
(async () => {
  if (!isSecureContext) throw new Error('기존 HTTPS 학습 주소를 확인하세요.');
  const fallback = localStorage.getItem('orange-notebook:v1:607');
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('orange-notebook');
    request.onupgradeneeded = () => request.transaction.abort();
    request.onerror = () => reject(new Error('기존 V1 저장소를 읽을 수 없습니다.'));
    request.onblocked = () => reject(new Error('다른 Orange Note 탭을 닫고 다시 실행하세요.'));
    request.onsuccess = () => resolve(request.result);
  });
  let rows;
  try {
    if (db.version !== 1) throw new Error('V1 저장소 버전을 확인하세요.');
    rows = await new Promise((resolve, reject) => {
      const names = ['recordings', 'progress'];
      const tx = db.transaction(names, 'readonly');
      const requests = names.map(name => {
        const store = tx.objectStore(name);
        return [store.getAllKeys(), store.getAll()];
      });
      tx.onabort = () => reject(tx.error ?? new Error('백업 읽기 실패'));
      tx.oncomplete = () => resolve(requests.map(([keys, values]) =>
        keys.result.map((key, index) => ({ key, value: values.result[index] }))));
    });
  } finally {
    db.close();
  }
  const recordings = await Promise.all(rows[0].map(async ({ key, value }) => {
    if (!(value.audio instanceof Blob) || value.id !== key) throw new Error('녹음 형식 오류');
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.readAsDataURL(value.audio);
    });
    return { key, value: { ...value, audio: { type: value.audio.type, base64 } } };
  }));
  const snapshot = { recordings, progress: rows[1], legacy607Raw: fallback };
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
  const counts = { recordings: recordings.length, progress: rows[1].length };
  const exportedAt = new Date().toISOString();
  const data = { format: 'orange-notebook-v1-safety-archive', version: 1, origin: location.origin,
    exportedAt, counts, sha256, snapshot };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'orange-notebook-v1-safety-archive-' + exportedAt.slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  console.info('V1 backup', counts, { sha256, legacy607Present: fallback !== null });
})();
```

```powershell
$backupFile = Read-Host "다운로드한 V1 백업 파일의 전체 경로"
node --input-type=module -e '
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const file = readFileSync(process.argv[1]);
const data = JSON.parse(file);
const hash = value => createHash("sha256").update(value).digest("hex");
assert.equal(data.format, "orange-notebook-v1-safety-archive");
assert.equal(data.version, 1);
assert.equal(hash(JSON.stringify(data.snapshot)), data.sha256, "내용 SHA-256 불일치");
for (const name of ["recordings", "progress"]) {
  const rows = data.snapshot[name];
  assert.ok(Array.isArray(rows));
  assert.equal(rows.length, data.counts[name], "레코드 수 불일치");
  assert.ok(rows.every(row => typeof row.key === "string" && row.key && row.value && typeof row.value === "object"));
  assert.equal(new Set(rows.map(row => row.key)).size, rows.length, "레코드 키 중복");
}
for (const { key, value } of data.snapshot.recordings) {
  assert.equal(value.id, key);
  assert.equal(typeof value.audio.type, "string");
  assert.equal(Buffer.from(value.audio.base64, "base64").toString("base64"), value.audio.base64);
}
assert.ok(data.snapshot.legacy607Raw === null || typeof data.snapshot.legacy607Raw === "string");
console.log("PASS", data.counts, { origin: data.origin, legacy607Present: data.snapshot.legacy607Raw !== null,
  snapshotSHA256: data.sha256, fileSHA256: hash(file) });
' $backupFile
```

## 승인 후 V2 가져오기와 백업

- 원래 운영 주소의 V2에서 **설정 → 기존 기록 확인 → V1 백업 다운로드 → 다운로드한 파일 검증** 순으로 진행한다. 진도·녹음·607을 확인한 뒤 **확인한 기존 기록 가져오기**를 한 번 실행한다. V1 사본은 원래 키를 유지하며 승인된 매핑은 0개다.
- V2 기록은 **설정 → 백업 및 복원 → 백업 다운로드**로 별도 보관한다. 복원 시 파일을 선택하고 검증된 수량을 확인한 뒤 **확인 후 복원**을 누른다. 충돌 시 [복구 절차](ONV2-09E_RELEASE_REPORT.md#장애-발생-시-복구)를 따른다.

AI 사용과 배포 조건은 [Preview 보고서](ONV2-09D_PREVIEW_VALIDATION_REPORT.md)에서 확인한다.
