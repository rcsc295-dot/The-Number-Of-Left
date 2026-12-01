// One presentation pass owns the ending screen and the Keeper's conversation.
(function (NL) {
    'use strict';
    function initializeTelevision(w) {
        w.television = {collectionUnlocked:false, protectedTakeUntil:0, familyUntil:0, lettersSeen:new Set()};
    }
    function protectedTakeHint(w, data) {
        if (w.time < w.television.protectedTakeUntil) return;
        w.television.protectedTakeUntil = w.time + w.c.FAMILY_AVAILABILITY.TAKE_HINT_COOLDOWN;
        NL.keeperReaction(w,'notice',null, NL.isBloodRelative(data) ?
            'Their meetings are a gift. You can give one back.' : 'This time can only be given.');
    }
    function familyDiscovery(w,data,activated=false) {
        if (data.kind !== 'letter' || w.completedEndings.has('family')) return;
        const tv=w.television;
        if (!activated) NL.queueContextHint(w,'unusual');
        if (!activated && tv.lettersSeen.has(data.letter)) return;
        tv.lettersSeen.add(data.letter);
        tv.familyUntil=w.time+7;
        if (activated) tv.qualifiedUntil=tv.familyUntil;
    }
    function updateTelevision(w) {
        const tv = w.television;
        if (tv.completion && tv.completion.until<=w.time) tv.completion=null;
    }
    function renderInformationPanel(game) {
        const ui = game.ui, w = game.world, story = game.keeperStory;
        const cinematic = story && !['rebellion','restored','assistance'].includes(story.phase);
        NL.renderKeeperStory(game);
        const ordinary = game.scene === 'world' && w?.cycle.phase === 'idle' && !cinematic;
        const panel = ui['information-panel'];
        if (!cinematic) panel.hidden = !ordinary;
        if (ordinary) {
            const tv = w.television, pair = w.sixSevenProgress;
            let title = '', left = '', right = '', letters = '';
            const cue=NL.contextHintVisible(w) && w.hints.current;
            // Committed endings precede brief status changes, then live clues and the default counter.
            if (pair.pending || pair.figures) { left='6'; right='7'; }
            else if (tv.completion) title=tv.completion.text;
            else if (!w.keeperReleased && (cue==='six' || cue==='seven')) { left='6'; right='?'; }
            else if (!w.completedEndings.has('family') && (tv.familyUntil>w.time || cue==='unusual')) {
                letters=Array.from(NL.FAMILY_LETTERS,letter=> w.family.letters.some(d=>d.letter===letter && d.activated)
                    ? 'qualified' : tv.lettersSeen.has(letter) ? 'discovered' : 'undiscovered').join(' ');
            } else if (!w.keeperReleased) {
                left=String(NL.collectionScore(w)); right=String(w.c.COLLECTION_THRESHOLD);
            } else {
                const hints=[];
                if(!w.completedEndings.has('family'))hints.push('Find the letters of FAMILY. Give each enough meetings to reach five and follow you.');
                if(!w.completedEndings.has('six-seven'))hints.push(pair.sixId?'Six is here. Give a different person enough meetings to reach seven.':'Find someone with six meetings. Give a different person enough to reach seven.');
                title=hints.length?hints[Math.floor((w.time-w.restoredAt)/9)%hints.length]:'Endings discovered · '+NL.ENDING_DEFINITIONS.filter(e=>w.completedEndings.has(e.id)).length+' / '+NL.ENDING_DEFINITIONS.length;
            }
            const signature = [title,left,right,letters].join('|');
            if (game.informationSignature !== signature) {
                game.informationSignature = signature;
                panel.dataset.mode = left ? 'scoreboard' : 'ending-status';
                const heading=ui['information-title'];
                heading.classList.toggle('family-status',!!letters);
                heading.textContent=title;
                heading.removeAttribute('aria-label');
                if (letters) {
                    const states=letters.split(' ');
                    heading.setAttribute('aria-label',states.map((state,i)=>NL.FAMILY_LETTERS[i]+' '+state).join(', '));
                    for (const [i,state] of states.entries()) {
                        const symbol=document.createElement('span');
                        symbol.textContent=NL.FAMILY_LETTERS[i];
                        symbol.dataset.state=state;
                        heading.append(symbol);
                    }
                }
                ui['information-title'].hidden=!!left;
                ui['score-six'].textContent=left;
                ui['score-seven'].textContent=right;
                ui['six-seven-scoreboard'].hidden=!left;
                ui['six-seven-scoreboard'].setAttribute('aria-label',left+' / '+right);
                panel.querySelector('.information-meta').hidden=!!left;
            }
        }
        const event = ordinary && w.narrative.current;
        // A place opens only by explicit activation of the nearby invitation.
        const nearby = ordinary && w.places.active && !event && !w.sixSevenProgress.pending &&
            w.places.markers.find(p => NL.distance(w.player,p) <= w.c.INTERACTION_RADIUS &&
                w.time-(w.places.lastUsed[p.id] ?? -Infinity) >= w.c.ENVIRONMENT_EVENT_COOLDOWN);
        const visible = !game.frozen && (!game.panel || game.panel==='control') &&
            (ordinary && (!w.keeperReleased || event || nearby || w.restoredTutorial));
        const card=ui['context-hint'], actions=ui['information-actions'];
        card.hidden=!visible;
        card.classList.toggle('restored-context',!!w?.keeperReleased);
        const current = visible && event || null;
        if (game.displayedEvent !== current) {
            game.displayedEvent=current;
            actions.replaceChildren();
            game.eventLine='';
            if (current) {
                let text=current.text;
                for (const person of w.population)
                    if (person.name && person.relationship==='STRANGER' && !NL.isBloodRelative(person))
                        text=text.replaceAll(person.name,'someone');
                game.eventLine=current.kind==='decision' ? text : text.match(/^.*?[.!?](?:\s|$)/)?.[0].trim() || text;
                for (const choice of current.choices) {
                    const b=document.createElement('button');
                    b.type='button'; b.dataset.choice=choice.id; b.textContent=choice.label;
                    actions.append(b);
                }
            }
            actions.hidden=!actions.childElementCount;
        }
        card.classList.toggle('outcome-leaving',current?.kind==='response' && current.elapsed>=w.c.RESTORED_RESPONSE_SECONDS-.4);
        if (!visible) return;
        card.classList.toggle('anger-walk',story?.phase==='rebellion');
        const dock=w.keeper.dock||0;
        const crowdedCorner=story?.phase!=='rebellion' && ((dock===2 && game.panel==='control') || (dock===0 && innerHeight<700));
        card.dataset.dock=['bottom-left','top-left','top-right'][crowdedCorner?1:dock];
        const k=w.keeper, warning=w.time<k.until;
        const hint=ordinary && NL.contextHintVisible(w) && NL.CONTEXT_HINTS[w.hints.current];
        const endingHint=!w.keeperReleased && hint && NL.endingHints.has(w.hints.current);
        let line = game.eventLine || (endingHint ? hint : w.keeperReleased ? '' : warning ? k.line : hint || '');
        if(w.restoredTutorial && !event && !nearby)line='The count is yours now. J and K still transfer meetings. Hold Space beside someone to spend time together.';
        ui['keeper-pair'].hidden=!!game.eventLine || !endingHint || w.hints.current==='unusual';
        ui['environment-actions'].hidden=!nearby;
        for (const button of ui['environment-actions'].children)
            button.hidden=button.dataset.place!==nearby?.id;
        const count = w.population.reduce((n,d)=>n+Number(!d.permanentlyGone && (d.meaningfulFriend || d.follow.remaining>0)),0);
        const level=k.anger>=85?7:k.anger>=68?8:k.anger>=50?6:k.anger>=35?4:k.anger>=25?3:Math.min(2,count);
        const face=warning && k.face?k.face:NL.keeperMoods[w.keeperMoodOverride ?? level].face;
        if (card.dataset.face!==face) {
            card.dataset.face=face;
            ui['guide-face'].src='assets/SVG/keeper/'+face+'.svg';
        }
        // After Re-Creation, decisions still have a home without bringing the defeated Keeper back.
        ui['guide-face'].hidden=!!w.keeperReleased;
        const place=w.keeperReleased && (nearby || (current?.type?.startsWith('place-') && w.places.markers.find(p=>'place-'+p.id===current.type)));
        const speaker=w.keeperReleased && (place || w.views.get(current?.ids?.[0]) || current?.anchor);
        if(w.keeperReleased){
            const anchor=speaker || w.player;
            card.style.setProperty('--context-x', (game.offsetX+anchor.x*game.scale)+'px');
            card.style.setProperty('--context-y', (game.offsetY+anchor.y*game.scale+20)+'px');
        }
        const name=ui['keeper-name'], label=w.keeperReleased?(place?.label || current?.title || 'A message'):'THE KEEPER';
        if (name.textContent!==label) name.textContent=label;
        ui['context-close'].hidden=current?.kind==='response' || (!current && (!hint || warning));
        if(w.restoredTutorial && !event && !nearby)ui['context-close'].hidden=false;
        ui['context-close'].setAttribute('aria-label',current?.kind==='decision'?'Leave question unanswered':'Dismiss message');
        if(story?.phase==='rebellion')line=k.line;
        if (ui['context-text'].textContent!==line) ui['context-text'].textContent=line;
        card.classList.toggle('speaking',!!line || !!nearby);
    }
    function bindInformationPanel(game) {
        const card=game.ui['context-hint'];
        card.addEventListener('click',event=>{
            const button=event.target.closest('button');
            if (!button || button.disabled || card.hidden || button.closest('[hidden]') || game.frozen) return;
            const w=game.world, story=game.keeperStory, active=w.narrative.current;
            if (button.dataset.place) {
                if (!game.playing || !NL.openPlace(w,button.dataset.place)) return;
            } else if (game.displayedEvent && active===game.displayedEvent) {
                if (button.dataset.choice) {
                    const resolve=active.type.startsWith('place-') ? NL.resolvePlaceChoice : NL.resolveFriendshipChoice;
                    const previousQueue=w.keeperReleased ? new Set(w.narrative.queue) : null;
                    const speaker=w.views.get(active.ids[0]) || w.player;
                    const anchor={x:speaker.x,y:speaker.y};
                    if(resolve(w,button.dataset.choice) && w.keeperReleased){
                        const messages=[w.narrative.current,...w.narrative.queue].filter(Boolean);
                        const outcomes=messages.filter(m=>m.kind==='story' && !previousQueue.has(m));
                        const reply=outcomes.at(-1);
                        if(reply){
                            // A group move can produce several descriptions of one choice.
                            // Keep unrelated queued events and show the final outcome once.
                            w.narrative.queue=messages.filter(m=>!outcomes.includes(m));
                            w.narrative.current=reply;
                            Object.assign(reply,{kind:'response',ids:active.ids,anchor,elapsed:0});
                            reply.type ||= active.type;
                        }
                        w.restoredTutorial=false;
                    }
                } else if (active.kind==='decision') NL.expireNarrative(w,'cancelled');
                else NL.dismissNarrative(w);
            } else if (button.id==='context-close' && !active) {
                w.restoredTutorial=false;
                w.hints.current=null; w.hints.time=0; w.hints.gap=2.5;
            } else return;
            game.input.releaseAll();
            renderInformationPanel(game);
            game.canvas.focus();
        });
    }
    Object.assign(NL,{initializeTelevision,updateTelevision,protectedTakeHint,familyDiscovery,renderInformationPanel,bindInformationPanel});
})(globalThis.NumberLeft);
