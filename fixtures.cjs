'use strict';

// Hand-authored expectations. None is calculated from the reference code.
function ad(adId, employerId, reference, openings, title='IT support', verified=true) {
  return {adId, employerId, reference, title, verified, openings};
}
function scenario(id,title,aim,ads,confirmedOpenings,unresolvedAdIds,totalOpenings) {
  return {id,title,aim,ads,expected:{confirmedOpenings,unresolvedAdIds,totalOpenings}};
}
module.exports = [
  scenario('shift','The missing shift','Two ads point to one day job. What can we say about the evening shift?',[
    ad('A','Lake','L-42',1,'IT support · day'),
    ad('B','Lake','L-42',null,'Helpdesk · day'),
    ad('C','Lake',null,1,'IT support · evening')
  ],1,['C'],null),
  scenario('agency','Three ads, one opening','Different agencies can use different titles for the same vacancy.',[
    ad('A','Harbour','HW-17',1,'Clockmaker'),
    ad('B','Harbour','HW-17',1,'Clock repair'),
    ad('C','Harbour','HW-17',1,'Watchmaker')
  ],1,[],1),
  scenario('kitchen','One ad, three openings','A single kitchen advert explicitly asks for three people.',[
    ad('A','River','R-12',3,'Kitchen assistant')
  ],3,[],3),
  scenario('many','Repeated hiring notice','Two copies of a notice for four positions still represent four positions.',[
    ad('A','Forge','M-2',4),ad('B','Forge','M-2',4)
  ],4,[],4),
  scenario('twins','Different employers','A reference can be local to a company.',[
    ad('A','Bay','7',1),ad('B','Hill','7',2)
  ],3,[],3),
  scenario('same-title','Same job title','One employer can advertise distinct positions under the same title.',[
    ad('A','Field','17',1),ad('B','Field','18',2)
  ],3,[],3),
  scenario('unverified','Unverified copy','An unverified record cannot borrow confidence from a matching source.',[
    ad('A','East','X',1),ad('B','East','X',8,'IT support',false)
  ],1,['B'],null),
  scenario('supplement','Count supplied once','One verified copy gives a position count omitted by the other.',[
    ad('A','Birch','4',null),ad('B','Birch','4',5)
  ],5,[],5),
  scenario('empty-count','All counts missing','A valid identifier alone cannot tell us the number of openings.',[
    ad('A','Gate','8',null),ad('B','Gate','8',null)
  ],0,['A','B'],null),
  scenario('conflict','Conflicting counts','Two verified originals disagree. Preserve the independent listing.',[
    ad('A','Park','81',2),ad('B','Park','81',1),ad('C','Park','82',4)
  ],4,['A','B'],null),
  scenario('bad-count','Invalid counts','A zero spoils the group. A negative value and a fraction each need review.',[
    ad('A','Sky','a',3),ad('B','Sky','a',0),ad('C','Sky','b',-2),ad('D','Sky','c',1.5)
  ],0,['A','B','C','D'],null),
  scenario('spacing','Whitespace and case','Trim the edges. Preserve the case of both identifiers.',[
    ad('A',' Pine ','X ',1),ad('B','Pine','X',1),ad('C','Pine','x',2),ad('D','pine','X',3)
  ],6,[],6),
  scenario('missing-id','Incomplete identities','A blank reference or missing employer cannot establish identity.',[
    ad('A',null,'T',1),ad('B','Moon','   ',1),ad('C',' ','T',2)
  ],0,['A','B','C'],null),
  scenario('order','Input order matters','A late conflict affects the first ad. Keep the review queue in original order.',[
    ad('Z','Fir','9',1),ad('B','Elm',null,1),ad('X','Fir','9',2),ad('A','Oak','4',3)
  ],3,['Z','B','X'],null),
  scenario('tuple','Punctuation in IDs','Employer and reference form a pair. A separator can appear in either string.',[
    ad('A','A|B','C',1),ad('B','A','B|C',1),ad('C','X:Y','Z',1),ad('D','X','Y:Z',1)
  ],4,[],4),
  scenario('empty','Empty snapshot','An empty input has no unresolved notices.',[],0,[],0)
];
