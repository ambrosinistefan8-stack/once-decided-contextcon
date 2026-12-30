'use strict';
(() => {
  const get = id => document.getElementById(id);
  const make = (tag,text,cls) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent=text;
    if (cls) el.className=cls;
    return el;
  };
  const {scenarios,before,after,handoff,retrieved} = measured;
  const transfer=handoff?.transfer;
  const paired=Boolean(transfer && retrieved);
  const n = scenarios.length;
  const number = i => String(i+1).padStart(2,'0');
  const url = i => '#case/'+scenarios[(i+n)%n].id;
  let index=0;
  let restore=false;
  const asCount = v => v === null ? 'Unknown' : String(v);
  const fileLink = (path,label) => {
    const link=make('a',label);
    link.href=path;
    link.target='_blank';
    link.rel='noopener';
    return link;
  };

  for (const [slot,record] of [['before',before],['after',after]]) {
    get(slot+'-score').textContent=record ? record.passed+'/'+n : '—';
  }
  if (before && after) {
    const change = after.passed-before.passed;
    get('score-note').textContent='Direct text · '+(change>0?'+':'')+change+' cases passed';
  } else get('score-note').textContent='Cases passed · — means no export measured';
  const suite = get('suite');
  const choose = get('case-select');
  scenarios.forEach((item,i) => {
    choose.add(new Option(item.title,String(i)));
    const link=make('a',number(i));
    link.href=url(i);
    const outcome = after ? (after.cases[i].diffs.length ? 'fail' : 'pass') : 'pending';
    link.dataset.status=outcome;
    link.title=item.title+(after?' · After: '+outcome:'');
    link.setAttribute('aria-label',link.title);
    suite.append(link);
  });
  if (after) get('suite-caption').textContent='Select a case. The marks show how the second export scored. ✓ passed, × failed.';
  get('next').addEventListener('click',()=>{location.hash=url(index+1);});
  get('prev').addEventListener('click',()=>{location.hash=url(index-1);});
  choose.addEventListener('change',()=>{location.hash=url(Number(choose.value));});
  get('try').addEventListener('click',()=>{restore=!restore; drawCase();});

  function show(value) {
    if (value === null) return '—';
    return typeof value==='string' && value.trim()!==value ? JSON.stringify(value) : String(value);
  }
  function drawInputs(ads) {
    const body=get('ads');
    body.replaceChildren();
    for(const ad of ads) {
      const tr=body.insertRow();
      tr.insertCell().textContent=ad.adId;
      const employer = tr.insertCell();
      employer.append(make('b',show(ad.employerId)),make('small',ad.title));
      const ref=tr.insertCell();
      ref.textContent=show(ad.reference);
      if(!ad.reference?.trim()) ref.className='missing';
      tr.insertCell().textContent=show(ad.openings);
      const flag=tr.insertCell();
      flag.textContent=ad.verified?'Yes':'No';
      if (!ad.verified) flag.className='missing';
    }
    if(!ads.length) {
      const empty=body.insertRow().insertCell();
      empty.colSpan=5;
      empty.textContent='No ads in this snapshot.';
    }
  }
  function drawDecisions({summary,decisions}) {
    get('confirmed').textContent=summary.confirmedOpenings;
    get('pending').textContent=summary.unresolvedAdIds.length;
    get('total').textContent=asCount(summary.totalOpenings);
    get('total').className=summary.totalOpenings===null?'unknown':'';
    const list=get('reasons');
    list.replaceChildren();
    for(const d of decisions) {
      const row=make('li',undefined,d.count===null?'open':'');
      row.append(make('b',d.rows.join(' + ')+' → '+(d.count===null?'Check':d.count+' job'+(d.count===1?'':'s'))),
        make('span',d.reason));
      list.append(row);
    }
    if(!decisions.length) list.append(make('li','No ads to count or check.'));
  }
  function drawComparison(item) {
    const outputs=get('outputs');
    outputs.replaceChildren();
    const labels={confirmedOpenings:'Confirmed jobs',totalOpenings:'Total jobs',unresolvedAdIds:'Unresolved ad IDs'};
    const build=(caption,record,expected=false)=>{
      const tr=outputs.insertRow();
      tr.append(make('th',caption));
      if(!record || record.error) {
        const empty=tr.insertCell();
        empty.colSpan=3;
        empty.textContent=record ? record.error : 'No export supplied';
      } else {
        const {actual,diffs}=record;
        for(const field of ['confirmedOpenings','unresolvedAdIds','totalOpenings']) {
          const td=tr.insertCell();
          td.textContent=field==='unresolvedAdIds' ? actual[field].join(', ')||'None' : asCount(actual[field]);
          if(diffs.includes(field)) {
            td.className='missing';
            td.title=labels[field]+' differs from the expected result';
            td.append(make('small','Mismatch'));
          }
        }
      }
      const verdict=expected?'Target':!record?'Not measured':record.diffs.length?'Fail':'Pass';
      tr.insertCell().append(make('span',verdict,'verdict '+verdict.toLowerCase().split(' ')[0]));
    };
    build('Expected',{actual:item.expected,diffs:[]},true);
    build('Before',before?.cases[index]);
    build('After',after?.cases[index]);
    if(paired){
      build('Meko follow-up',retrieved.cases[index]);
      outputs.lastElementChild.className='separate';
    }
    get('comparison-note').textContent=restore ?
      'The experiment above changes only the reference result. These rows still describe the original missing shift.' :
      'Before and After compare the original two sessions. The separate follow-up used the rule recovered from Meko.';
  }
  function drawCase() {
    const item=scenarios[index];
    const ads=item.ads.map(row=>({...row}));
    const adjustable=item.id==='shift';
    if (adjustable && restore) ads[2].reference='L-43';
    get('experiment').hidden=!adjustable;
    get('try').setAttribute('aria-pressed',String(restore));
    get('try').textContent=restore?'Remove reference L-43':'Restore reference L-43';
    get('switch-note').textContent=restore?'What-if only. Scores stay fixed.':'Try a second verified listing.';
    get('output-heading').textContent=restore?'What-if result':'Reference result';
    get('aim').textContent=item.aim;
    get('case-number').textContent='Case '+number(index)+' / '+n;
    choose.value=String(index);
    for (const [i,link] of [...suite.children].entries()) {
      if(i===index)link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    }
    get('lab-link').href=url(index);
    drawInputs(ads);
    drawDecisions(reviewVacancies(ads));
    drawComparison(item);
  }

  function trail() {
    const stages=[
      ['Codex wrote ADR-001','Local file','The decision defines when verified ads describe the same opening.'],
      ['Before · Claude Code','Session notes','The first session had the export contract without the counting rule. It counted each verified ad with a valid number separately.'],
      ['After · Claude Code','Session notes','A separate session received the text of ADR-001 directly in its context. Tools were disabled.'],
      ['Original comparison',before&&after?'Saved results':'Incomplete','These first two exports were tested before the successful Meko transfer.']
    ];
    if(paired){
      get('handoff-strip').hidden=false;
      get('transfer-summary').textContent='Two SDK clients · '+transfer.bytes.toLocaleString('en-US')+' identical bytes';
      get('retrieved-score').textContent='Third export '+retrieved.passed+'/'+n;
      stages.push(['Separate Meko transfer','Saved results','One client stored ADR-001. A second client searched the same isolated datapack once. The recovered bytes matched the local file.'],
        ['Third export · Claude Code','Saved results','A script passed the recovered text and contract to a fresh session through standard input. Tools were disabled. This export passed '+retrieved.passed+' of '+n+' cases.']);
      const labels=['Isolated datapack checked','Writer session opened','One memory write started','Write acknowledged','New reader session opened','One search returned identical text'];
      transfer.events.forEach(({at},i)=>{
        const li=make('li');
        const clock=make('time',at.slice(11,23)+' UTC');
        clock.dateTime=at;
        li.append(clock,make('span',labels[i]));
        get('events').append(li);
      });
      get('match-summary').append(make('span','Original and recovered ADR-001 share this SHA-256 digest.'),make('code',transfer.sha256));
    }else{
      get('match-summary').textContent='No complete follow-up is recorded.';
      get('receipt').hidden=true;
    }
    for(const [title,state,hint] of stages) {
      const li=make('li');
      const local=state==='Local file'||state==='Saved results';
      li.append(make('b',title),make('span',state,'verdict '+(local?'pass':'not')),make('small',hint));
      get('trace').append(li);
    }
    get('evidence-note').textContent='The SDK clients handled the network calls. Claude Code received plain text. The browser replays saved results offline.';
    for (const [file,hash] of [
      ['ADR-001.md',measured.adr],['fixtures.cjs',measured.suite],['decision.js',measured.engine],
      [before?.file,before?.sha256],[after?.file,after?.sha256],[retrieved?.file,retrieved?.sha256],[handoff?.source,handoff?.sha256]
    ]) {
      if (!file || !hash) continue;
      const row=make('div');
      row.append(fileLink(file,file), make('code','SHA-256 '+hash));
      get('digests').append(row);
    }
  }
  const homeTitle=get('title').textContent;
  const homeText=get('intro-copy').textContent;
  function route() {
    if (location.hash==='#main') return;
    const isTrail=location.hash==='#handoff';
    const switched=get('lab').hidden!==isTrail;
    get('lab').hidden=isTrail;
    get('trail').hidden=!isTrail;
    const current=get(isTrail?'trail-link':'lab-link');
    current.setAttribute('aria-current','page');
    get(isTrail?'lab-link':'trail-link').removeAttribute('aria-current');
    get('title').textContent=isTrail?'How did the rule reach Claude Code?':homeTitle;
    get('intro-copy').textContent=isTrail?
      'The first pair tests a direct text handoff. The follow-up asks whether a separate Meko reader can recover the same rule for another coding session.':homeText;
    get('inspect-link').href=isTrail?'meko-evidence.json':'#handoff';
    get('inspect-link').textContent=isTrail?'Open record ↗':'View evidence →';
    if(isTrail){get('inspect-link').target='_blank';get('inspect-link').rel='noopener';}
    else get('inspect-link').removeAttribute('target');
    if(!isTrail) {
      index=Math.max(0,scenarios.findIndex(item=>location.hash==='#case/'+item.id));
      restore=false;
      drawCase();
    }
    if(switched) {
      get('title').focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }
  suite.addEventListener('click',evt=>{
    if (evt.target.closest('a')) get('lab').scrollIntoView({block:'start'});
  });
  trail();
  route();
  window.addEventListener('hashchange',route);
})();
