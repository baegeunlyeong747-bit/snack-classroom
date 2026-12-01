const labels = ['총 내용량 (g)','열량 (kcal)','나트륨 (mg)','탄수화물 (g)','당류 (g)','지방 (g)','트랜스지방 (g)','포화지방 (g)','콜레스테롤 (mg)','단백질 (g)'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/' && request.method === 'GET') {
      return new Response(page, {headers:{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer'}});
    }
    if (url.pathname !== '/api/records') return new Response(null,{status:404});
    const room = request.headers.get('X-Classroom') || '';
    const reply = (data, status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
    if (!/^[a-f0-9]{32}$/.test(room)) return reply({error:'수업 링크를 다시 확인해 주세요.'},400);
    try {
      if (request.method === 'GET') {
        const {results} = await env.DB.prepare('SELECT id, data FROM records WHERE room = ? ORDER BY created_at DESC, id DESC').bind(room).all();
        return reply(results.map(row => {
          const {student, mine, extra, reason, values} = JSON.parse(row.data);
          return {id:row.id, student, mine, extra, reason, values:values.map(value => value.slice(0,2))};
        }));
      }
      if (request.method !== 'POST') return reply({},405);
      const raw = await request.text();
      if (raw.length > 8000) return reply({error:'입력 내용이 너무 길어요.'},413);
      let record;
      try { record = JSON.parse(raw); } catch { return reply({error:'입력 내용을 확인해 주세요.'},400); }
      const fits = (value, length) => typeof value === 'string' && value.length <= length;
      if (!record || !/^[a-f0-9-]{36}$/.test(record.id || '') ||
          !['student','mine','extra','reason'].every(key => fits(record[key], key==='reason'?600:60)) ||
          !['student','mine'].every(key => record[key].trim()) ||
          !Array.isArray(record.values) || record.values.length !== 11 ||
          !record.values.every(row => Array.isArray(row) && row.length===2 && row.every(value => fits(value,16)))) {
        return reply({error:'학생 번호, 과자 이름과 표의 내용을 확인해 주세요.'},400);
      }
      const {id, student, mine, extra, reason, values} = record;
      await env.DB.prepare('INSERT OR IGNORE INTO records (room,id,data) VALUES (?,?,?)')
        .bind(room,id,JSON.stringify({student,mine,extra,reason,values})).run();
      return reply({ok:true},201);
    } catch {
      return reply({error:'기록을 불러오거나 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'},503);
    }
  }
};

const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>과자 봉지 속 영양 탐정</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Jua&family=Gowun+Dodum&display=swap');
*{box-sizing:border-box}
body{margin:0;background:#fff7ed;color:#442d3d;font:17px/1.55 "Gowun Dodum",system-ui,sans-serif;background-image:radial-gradient(#edcbbb 1px,transparent 1px);background-size:22px 22px}
header{background:#ffe2e6;border-bottom:3px solid #edb1c4}
header div,main{max-width:870px;margin:auto;padding:24px}
header div{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}
h1,h2,summary,button{font-family:"Jua","Gowun Dodum",system-ui,sans-serif;font-weight:400}
h1,h2,p{margin:0 0 12px}h1{font-size:clamp(29px,6vw,52px);line-height:1.1;margin:0}h2{font-size:26px}
button,input,textarea{font-size:inherit}button{cursor:pointer;color:#563449;border:2px solid #ebbed0;border-radius:999px;padding:9px 17px;background:#fff;white-space:nowrap}
button.primary,button[aria-selected=true]{background:#8a3560;color:white;border-color:#8a3560}header button{background:#fff9e2}
nav{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px}
.card{background:#fffdf9;border:2px solid #efd1d7;border-radius:24px;padding:clamp(14px,3vw,26px);margin-bottom:16px;box-shadow:0 4px 0 #f4e1dc}
.card:nth-of-type(2n){border-color:#dacaed}
.grid{display:grid;grid-template-columns:1fr 2fr;gap:14px}
label{display:block;font-weight:700}input,textarea{font-family:inherit;width:100%;padding:8px;border:1px solid #c6a5b8;border-radius:12px;background:white;color:inherit}label input,label textarea{display:block;margin-top:5px}
input:focus,textarea:focus,button:focus-visible{outline:3px solid #b77ad0;outline-offset:2px}
table{width:100%;min-width:300px;border-collapse:collapse}th,td{border:1px solid #ead7e7;padding:5px 8px;text-align:center}thead{background:#f0e4fb}tbody th{text-align:left;width:42%}tbody tr:nth-child(even){background:#fcf6f9}.scroll{overflow:auto}small{display:block;color:#6a4b61;margin-top:8px}
textarea{min-height:85px}#status{min-height:1.5em;margin:10px 0;color:#773356}
#records article summary{cursor:pointer;font-size:22px;overflow-wrap:anywhere}#records article p{margin-top:10px;overflow-wrap:anywhere}#records article div.scroll{margin-top:10px}
.galleryBar{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:12px}.galleryBar h2{margin:0}[hidden]{display:none!important}
@media(max-width:500px){header div,main{padding:14px}.grid{grid-template-columns:1fr;gap:10px}th,td{padding:4px}}
</style>
<header><div><h1><span aria-hidden="true">🍪</span> 과자 봉지 속 영양 탐정</h1><button id="share" hidden>수업 링크 복사</button></div></header>
<main>
<section class="card" id="welcome"><h2>우리 반 수업 열기</h2><p>수업을 열고 같은 링크를 나누면, 각자 기록하고 함께 볼 수 있어요.</p><button id="start" class="primary">새 수업 열기</button></section>
<div id="classroom" hidden>
<nav aria-label="수업 화면"><button id="write" aria-selected="true">내 기록 쓰기</button><button id="gallery" aria-selected="false">우리 반 기록 보기</button></nav>
<form id="form">
<section class="card"><h2>내 과자 소개</h2>
<div class="grid"><label>학생 번호<input name="student" required maxlength="12" placeholder="예: 12번"></label>
<label>내 과자 이름<input name="mine" required maxlength="60" placeholder="과자 봉지에 적힌 이름"></label></div></section>
<section class="card"><h2>영양성분표 기록</h2><div class="scroll"><table><thead><tr><th>살펴볼 항목</th><th>표시량</th><th>비율 (%)</th></tr></thead><tbody id="rows"></tbody></table></div><small>비율은 포장지에 적힌 1일 기준치 비율을 옮겨요. 비율 표시가 없으면 빈칸으로 두어도 돼요.</small></section>
<section class="card"><h2>내가 발견한 점</h2><label>영양성분표에서 눈에 띈 점이 있나요? (선택)<textarea name="reason" maxlength="600" placeholder="예: 당류의 1일 기준치 비율이 12%였어요."></textarea></label></section>
<button class="primary" id="submit">우리 반에 기록 올리기</button>
</form>
<section id="board" hidden><div class="galleryBar"><h2>우리 반 기록 <span id="count"></span></h2><button id="refresh">새로고침</button></div><div id="records"></div></section>
</div><p id="status" role="status"></p></main>
<script>
const labels = ${JSON.stringify(labels)};
const find = id => document.getElementById(id);
const room = location.hash.slice(1);
const form = find('form');
const status = message => {find('status').textContent = message;};
const element = (tag,text) => {const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
const activeRoom = /^[a-f0-9]{32}$/.test(room);
find('welcome').hidden=activeRoom;
find('classroom').hidden=!activeRoom;
find('share').hidden=!activeRoom;
find('start').onclick=()=>{location.hash=crypto.randomUUID().replaceAll('-','');location.reload();};
find('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);status('수업 링크를 복사했어요.');}catch{status('주소창의 수업 링크를 복사해 주세요.');}};
for (const [index, label] of [...labels,''].entries()) {
  const row=find('rows').insertRow();
  const title=element('th',label);
  title.scope='row';
  row.append(title);
  if (!label) {
    const input=element('input');input.name='extra';input.maxLength=60;input.placeholder='직접 적기';input.setAttribute('aria-label','추가 항목 이름');title.append(input);
  }
  for(const [column,key] of ['표시량','비율'].entries()){
    const input=element('input');
    input.name='value-'+index+'-'+column;input.maxLength=16;input.setAttribute('aria-label',(label||'추가 항목')+' '+key);
    row.insertCell().append(input);
  }
}
async function request(method,data){
  const response=await fetch('/api/records',{method,headers:{'X-Classroom':room,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});
  const result=await response.json();
  if(!response.ok)throw new Error(result.error);
  return result;
}
function show(board){
  form.hidden=board;find('board').hidden=!board;
  find('write').setAttribute('aria-selected',String(!board));find('gallery').setAttribute('aria-selected',String(board));
  if(board)loadRecords();
}
find('write').onclick=()=>{status('');show(false);};
find('gallery').onclick=()=>{status('');show(true);};
find('refresh').onclick=loadRecords;
let draftId=crypto.randomUUID();
form.onsubmit=async event=>{
  event.preventDefault();
  const button=find('submit');button.disabled=true;
  const fields=new FormData(form);
  const get=key=>String(fields.get(key)||'').trim();
  const values=[...labels,''].map((_,i)=>[0,1].map(j=>get('value-'+i+'-'+j)));
  try{
    await request('POST',{id:draftId,student:get('student'),mine:get('mine'),extra:get('extra'),reason:get('reason'),values});
    form.reset();draftId=crypto.randomUUID();
    status('우리 반 기록에 올렸어요.');show(true);
  }catch(error){status(error.message||'저장에 실패했어요. 다시 시도해 주세요.');}
  finally{button.disabled=false;}
};
function recordCard(record){
  const card=element('article');card.className='card';
  const details=element('details');
  details.append(element('summary',record.student+' · '+record.mine));
  if(record.reason)details.append(element('p',record.reason));
  const table=element('table');const head=table.createTHead().insertRow();
  ['항목','표시량','비율 (%)'].forEach(text=>head.append(element('th',text)));
  const body=table.createTBody();
  [...labels,record.extra].forEach((label,i)=>{
    if(!label)return;
    const row=body.insertRow();row.append(element('th',label));
    record.values[i].forEach(value=>row.insertCell().textContent=value||'—');
  });
  const scroll=element('div');scroll.className='scroll';scroll.append(table);details.append(scroll);card.append(details);
  return card;
}
let loading=false;
async function loadRecords(){
  if(loading)return;
  loading=true;find('refresh').disabled=true;
  try{
    const records=await request('GET');
    find('count').textContent=records.length+'건';
    const existing=new Map([...find('records').children].map(card=>[card.dataset.id,card]));
    find('records').replaceChildren(...(records.length?records.map(record=>{const card=existing.get(record.id)||recordCard(record);card.dataset.id=record.id;return card;}):[element('p','아직 올라온 기록이 없어요.')]));
  }catch(error){status(error.message||'기록을 불러오지 못했어요.');}
  finally{loading=false;find('refresh').disabled=false;}
}
if(activeRoom)setInterval(()=>{if(!find('board').hidden&&!document.hidden)loadRecords();},8000);
</script></html>`;
