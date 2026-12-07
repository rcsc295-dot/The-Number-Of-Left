// Narrative transport shares Game's clock and input. A rehearsal owns an isolated world.
(function (NL) {
    'use strict';
    const keeperMoods = [
        {face: 'neutral', line: 'Every number is a chance to meet again.'},
        {face: 'friendly', line: 'Look. Someone has chosen to stay.'},
        {face: 'curious', line: 'Do they walk beside you even when I look away?'},
        {face: 'worried', line: 'I thought there would always be room beside you.'},
        {face: 'suspicious', line: 'What did you promise them while I was gone?'},
        {face: 'upset-tears', line: 'They used to look at me before they moved.'},
        {face: 'angry-red', line: 'I gave them those meetings. I remember every one.'},
        {face: 'obsessive', line: 'Stay where I can count you. All of you.'},
        {face: 'angry', line: 'Stand still. I need to count you again.'}
    ];

    const duration={credits:5.4,interrupt:4.2,wrath:3,punishment:5,transform:2.5,
        victory:8,expand:2,refusal:2,recreation:3};
    class KeeperStory {
        constructor(game,mode,phase=mode==='normal'?'credits':'opening',battleSettings=null) {
            this.game=game;this.mode=mode;this.entry=phase;this.automatic=['standard','quick'].includes(mode);
            this.rate=mode==='quick'?1.8:1;
            this.collectionEncounter = battleSettings?.collectionEncounter;
            this.saved={world:game.world,scene:game.scene,panel:game.panel,paused:game.paused,
                endKind:game.endKind,ending:game.ending,endingReturnElapsed:game.endingReturnElapsed,
                meetingScene:game.meetingScene,quote:game.quote,demo:game.demo,
                guideReturn:game.guideReturn,createReturn:game.createReturn,
                instructionDemoTime:game.instructionDemoTime,
                discoveryQueue:game.discoveryQueue,discoveryTime:game.discoveryTime};
            this.world=mode==='normal'?game.world:new NL.World(game.c);
            if(this.preview){
                const toast=game.ui['discovery-toast'];
                this.savedToast={markup:toast.innerHTML,hidden:toast.hidden,preview:toast.dataset.preview};
                this.savedControls={
                    selectedId:game.dev.selectedId,message:game.dev.message,
                    held:game.ui['dev-held'].value,total:game.ui['dev-total'].value
                };
                game.discoveryQueue=[];
                game.discoveryTime=0;
                toast.hidden=true;
                this.world.developmentUsed=true;
                if(battleSettings){
                    this.startPhase=battleSettings.stage;
                    for(const id of battleSettings.rewards)this.world.completedEndings.add(id);
                }
            }
            game.world=this.world;game.keeperStory=this;game.paused=false;
            this.cast=this.world.forgottenSix ||= NL.makeMemories(this.world);
            this.enter(phase);
        }
        get preview(){return this.mode!=='normal';}
        get finalStrike(){return this.phase==='victory' && this.age<1.6;}
        get acceptsInput(){return !(this.phase==='battle' && (this.battle.defeated || this.battle.introduction!==null)) && !this.paused && ['battle','rebellion','assistance','restored'].includes(this.phase) && !this.automatic;}
        enter(phase) {
            if(['wrath','punishment','transform'].includes(phase) && !this.keeperOrigin){
                const box=this.game.ui['guide-face'].getBoundingClientRect();
                this.keeperOrigin=box.width?{x:box.x+box.width/2,y:box.y+box.height/2,h:box.height}:null;
            }
            if(phase==='transform'){
                const rect=this.game.ui['information-panel'].getBoundingClientRect();
                // Direct CONTROL entry can start from a closed caption or ordinary TV.
                this.mergeFrom=rect.width?{width:rect.width,bottom:rect.bottom,screen:this.game.ui['tv-screen'].clientHeight}:null;
            }
            this.game.dialogue.close();
            this.game.ui['connection-card'].close();
            const leavingBattle=this.phase==='battle';
            this.phase=phase;this.age=0;
            const g=this.game,w=this.world;
            g.input.releaseAll();g.scene='world';g.endKind=null;g.ending=null;
            if (phase==='credits' || phase==='wrath' || phase==='punishment') {
                w.narrative.queue.length=0;
                if(w.narrative.current) NL.expireNarrative(w,phase);
            }
            if (phase==='revelation') {
                this.lineIndex=0;
                this.showRevelation();
            } else if (phase==='opening') {
                this.phase='first-meeting';NL.startMeeting(g);
            } else if(phase==='assistance') {
                if(!this.automatic) NL.setCollectedForTesting(w,w.c.KEEPER_ARRIVALS.GROUP_AT);
                w.television.collectionUnlocked=true;
            } else if(phase==='universe') {
                NL.claimEnding(w,'time');g.scene='ending';g.endKind='time';g.ending=new NL.TimeEnding(w);
            } else if(phase==='rebellion') {
                w.rebellion.unlocked=true;
                Object.assign(w.keeper,{anger:0,until:0,pending:[],dock:0});
                w.powerLocked=false;
                if(w.narrative.current)NL.expireNarrative(w,'revelation');
                w.narrative.queue.length=0;
                if(!g.panel)g.canvas.focus();
            } else if(phase==='wrath'||phase==='punishment') {
                w.powerLocked=true;
                this.losses ||= [...w.views.values()].map(v=>({v,n:v.data.encountersLeft}));
            } else if(phase==='battle') {
                this.battle=new NL.KeeperBattle(this,this.startPhase||0);
            } else if(phase==='victory' && !this.battle){
                // A standalone cinematic rehearsal enters with the same completed formation.
                this.battle=new NL.KeeperBattle(this,5);
                this.battle.hp=0;this.battle.joined=true;
            } else if(phase==='restored') {
                this.recreateWorld();
                return;
            }
            if(leavingBattle || phase==='battle' || phase==='victory')g.fit();
            g.informationSignature=null;g.syncUI();
            // A rehearsal uses the same reading gates. Return to its console after confirmation.
            if(phase==='battle' && !this.briefed){
                if(this.automatic)g.guideReturn=g.panel;
                g.showPanel('battle-instructions');
            }
        }
        recreateWorld() {
            const g = this.game;
            const previous = this.world;
            const genuine = this.mode === 'normal' && !previous.developmentUsed;
            const history = {
                collectedMeetings: NL.collectionScore(previous),
                narrative: previous.narrative.history.slice(),
                keeperEvents: new Set(previous.keeper.seen),
                guidance: new Set(previous.hints.seen),
                companions: this.cast.map(view => view.data.name)
            };

            g.resetGameplayState(false);
            const restored = g.world;
            restored.historyBeforeRecreation = history;
            restored.completedEndings = new Set(previous.completedEndings);
            if (genuine) {
                for (const id of g.discoveredEndings) restored.completedEndings.add(id);
            }
            restored.keeperReleased = true;
            restored.restoredAt = 0;
            restored.developmentUsed = !genuine;
            restored.hints.current = null;
            restored.hints.queue.length = 0;
            restored.restoredPalette = restored.c.CYCLE_PALETTES[0];
            restored.socialClock.nextAllowedAt = 6;
            if (restored.completedEndings.has('family')) restored.family.reset();
            if (genuine || this.preview) NL.enableVisitors(restored);

            if (!this.preview) {
                g.keeperStory = null;
                g.recordDiscovery('recreation');
            } else {
                this.world = restored;
                this.automatic = false;
                this.paused = false;
                this.battle = null;
                this.losses = null;
                restored.completedEndings.add('recreation');
            }
            g.meetingScene = null;
            g.guideReturn = null;
            g.fit();
            g.showPanel('create-guide');
        }
        exit() {
            const g=this.game;
            g.dialogue.close();
            g.ui['connection-card'].close();
            Object.assign(g,this.saved,{keeperStory:null,informationSignature:null,selectSignature:null});
            if(this.preview){
                const toast=g.ui['discovery-toast'];
                toast.innerHTML=this.savedToast.markup;
                toast.hidden=this.savedToast.hidden;
                if(this.savedToast.preview===undefined)delete toast.dataset.preview;
                else toast.dataset.preview=this.savedToast.preview;
                const {selectedId,message,held,total}=this.savedControls;
                Object.assign(g.dev,{selectedId,message});
                g.ui['dev-held'].value=held;
                g.ui['dev-total'].value=total;
            }
            g.input.releaseAll();g.fit();g.syncUI();
            (g.panel==='control'?g.ui.control:g.paused?g.ui.resume:g.canvas).focus({preventScroll:true});
        }
        continueQuote(){
            if(this.phase!=='quote' || this.paused || this.game.frozen || this.game.panel)return;
            const reveal=NL.t(this.game.c.KEEPER_STORY.QUOTATION).length/22;
            if(this.age<reveal)this.age=reveal;
            else this.enter('quote-fade');
        }
        showRevelation() {
            const [speaker,words]=NL.revelation[this.lineIndex];
            const human=typeof speaker==='number', player=speaker==='player';
            this.game.dialogue.open({
                name:human?this.cast[speaker].data.name:player?NL.protagonistIdentity(this.world):'The Keeper',
                portrait:human||player?null:'assets/SVG/keeper/'+speaker+'.svg',
                colour:human?this.world.c.CYCLE_PALETTES[speaker].outline:player?'#c5d0c6':'#cbd8b7',
                words,done:()=>{
                    if(this.lineIndex===1)this.world.protagonistRevealed=true;
                    if(++this.lineIndex===NL.revelation.length)this.enter('rebellion');
                    else this.showRevelation();
                }
            });
        }
        update(dt) {
            if(this.paused || (this.phase==='battle' && this.battle.defeated))return;
            if(this.phase==='battle' && this.battle.introduction!==null)return;
            const w=this.world,g=this.game;
            const strike=this.finalStrike;
            dt*=this.rate;this.age+=dt;
            if(strike && !this.finalStrike)g.fit();
            switch(this.phase){
            case 'first-meeting':NL.updateMeeting(g,dt);return;
            case 'assistance': {
                // Walk the demo player through the same collection economy used in a live run.
                const donor=[...w.views.values()].filter(v=>v.state==='present' &&
                    v.data.kind==='person' && NL.canTakeFrom(v.data) && !v.data.briefEncounter && v.data.encountersLeft!==8 && v.data.encountersLeft>0)
                    .sort((a,b)=>NL.distance(w.player,a)-NL.distance(w.player,b))[0];
                if(this.automatic && donor){
                    w.player.moveTarget={x:donor.x,y:donor.y};
                    g.input.actions.push('take');
                }
                w.update(dt,g.input,0,true);
                NL.updateNarrativePresentation(w,dt);
                NL.checkTakenEnding(w);
                if(w.endingTriggered==='time')this.enter('universe');
                return;
            }
            case 'universe':
                g.ending.update(dt);
                if(g.ending.complete){w.completedEndings.add('time');g.resumeAfterEnding();this.enter('credits');}return;
            case 'rebellion': {
                // Only movement and the existing walking animation run during this seven-second beat.
                w.time+=dt;
                w.player.update(dt,g.input,false,w);
                for(const person of w.views.values()){
                    w.updateCharacter(person,dt);
                    if(person.walk)NL.updateWalkAnimation(person,dt);
                }
                w.keeper.anger=Math.min(100,Math.floor(this.age*100/7));
                w.keeper.dock=Number(w.keeper.anger>=50);
                const beat=Math.min(3,Math.floor(this.age/2));
                w.keeper.line=["Why aren't you listening?",'I gave you everything.','You only had to obey.','Enough.'][beat];
                w.keeper.face=['suspicious','upset','angry-red','angry'][beat];
                w.keeper.until=w.time+1;
                if(this.age>=7)this.enter('punishment');
                return;
            }
            case 'revelation':return;
            case 'battle':this.battle.update(dt,g.input,this.automatic);return;
            case 'quote-fade':if(this.age>=1)this.enter('closure');return;
            case 'closure':return;
            case 'quote':return;
            }

            if(this.age>=duration[this.phase]){
                const order=['credits','interrupt','revelation','rebellion','wrath','punishment','transform','battle','victory','expand','refusal','recreation','quote'];
                this.enter(order[order.indexOf(this.phase)+1]);
            }
        }
        drawScene(ctx) {
            const w=this.world,g=this.game,t=this.age,p=this.phase,pal=w.c.CYCLE_PALETTES;
            if(['universe','rebellion','assistance','restored','wrath'].includes(p))return false;
            if(p==='battle' || this.finalStrike){
                const f=this.battle.field,dpr=g.dpr;
                ctx.save();ctx.setTransform(f.scale*dpr,0,0,f.scale*dpr,f.originX*dpr,f.originY*dpr);
                this.battle.draw(ctx);
                if(this.finalStrike){
                    const endY=f.screenBottom,send=NL.smooth(t/.7),player=this.battle.p;
                    ctx.globalAlpha=NL.clamp((1.6-t)/.55,0,1);
                    ctx.lineCap='round';
                    for(const [i,ally] of this.cast.entries()){
                        ctx.strokeStyle=pal[i].outline;ctx.lineWidth=3.5;ctx.beginPath();
                        ctx.moveTo(ally.x,ally.y-15);
                        ctx.lineTo(NL.lerp(ally.x,this.battle.bossX,send),NL.lerp(ally.y-15,endY,send));ctx.stroke();
                    }
                    ctx.strokeStyle='#f2ebd9';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(player.x,player.y-20);
                    ctx.lineTo(NL.lerp(player.x,this.battle.bossX,send),NL.lerp(player.y-20,endY,send));ctx.stroke();
                }
                ctx.restore();return true;
            }
            if(p==='punishment'||p==='transform'){
                NL.drawBackground(ctx,w.c);
                if(p==='punishment')for(const {v,n} of this.losses){
                    const fade=1-NL.smooth((t-3)/1.6);
                    const shown=Math.ceil(n*Math.max(0,1-t/3)**2);
                    if(v.data.kind==='letter')NL.drawLetter(ctx,{...v,opacity:v.opacity*fade},w.c,shown);
                    else NL.drawCharacter(ctx,{...v,opacity:v.opacity*fade},w.c,g.reducedMotion,shown);
                }
                const travel=p==='transform'?NL.smooth(t/2.5):0;
                const field=NL.battlefield(innerWidth,innerHeight);
                const destinationY=(field.originY+602*field.scale-g.offsetY)/g.scale;
                if(travel){
                    ctx.save();ctx.globalAlpha=travel;ctx.fillStyle='#303a35';
                    ctx.fillRect((innerWidth*.025-g.offsetX)/g.scale,(field.originY-g.offsetY)/g.scale,
                        innerWidth*.95/g.scale,innerHeight*.95/g.scale);ctx.restore();
                }
                NL.drawCharacter(ctx,{...w.player,x:NL.lerp(w.player.x,550,travel),
                    y:NL.lerp(w.player.y,destinationY,travel),assimilation:w.player.assimilation*(1-travel)},w.c,true,null);return true;
            }
            ctx.fillStyle='#090e0c';ctx.fillRect(-4000,-4000,9100,8700);
            ctx.textAlign='center';
            const line=(text,y,size,color='#f0eee6')=>{ctx.font=size+'px Georgia';ctx.fillStyle=color;NL.drawLabel(ctx,text,550,y,935);};
            if(p==='credits'){
                    const top=485-t*165;
                    ['A WORLD CREATED BY','DIRECTED BY','EVERY ENCOUNTER ARRANGED BY','EVERY ENDING DECIDED BY'].forEach((role,i)=>{
                        line(role,top+i*125,16,'#cbd1ca');line('THE KEEPER',top+42+i*125,34);
                    });
            }
            if(p==='interrupt'||p==='revelation'){
                const a=p==='interrupt'?t:duration.interrupt;
                const grip=NL.smooth(a/1.05),pull=NL.smooth((a-1.05)/1.65),settle=NL.smooth((a-2.7)/1.45);
                const leftEdge=-g.offsetX/g.scale,rightEdge=(innerWidth-g.offsetX)/g.scale;
                const split=[(leftEdge-210-443)*pull,(rightEdge+210-651)*pull];
                if(a<2.7){
                    ctx.globalAlpha=NL.smooth(a/.32);
                    for(const [i,word] of ['HAPPY','ENDING'].entries()){
                        ctx.font='52px Georgia';ctx.fillStyle='#eee9df';NL.drawLabel(ctx,word,[443,651][i]+split[i],330);
                    }
                    ctx.globalAlpha=1;
                }
                for(const [i,v] of this.cast.entries()){
                    const side=Number(i>=3),contact=(side?582:378)+(i%3)*64;
                    const startX=[leftEdge,380,525,605,731,rightEdge];
                    v.x=NL.lerp(NL.lerp(startX[i],contact,grip)+split[side],325+i*90,settle);
                    v.y=NL.lerp(NL.lerp([205,510,185,505,175,435][i],350,grip),405,settle);
                    const speaker=p==='revelation' && NL.revelation[this.lineIndex][0]===i;
                    v.moving=p==='interrupt';v.step=a*12+i;v.visual.scale=speaker?2.08:1.85;
                    v.opacity=speaker||p==='interrupt'?1:.85;
                    NL.drawCharacter(ctx,v,w.c,g.reducedMotion,null);
                    if(a>=1.05 && a<2.7)NL.stroke(ctx,v.x,v.y-25,v.x+(side?7:-7),321,pal[i].outline,2.8);
                }
            }
            if(p==='victory'||p==='expand'){
                const center={x:550,y:450}, merge=p==='expand'?1:NL.smooth((t-5.2)/2.8);
                // The black silhouette remains legible against the familiar paper until it fills the frame.
                ctx.fillStyle=w.c.PALETTE.paper;ctx.fillRect(-4000,-4000,9100,8700);
                for(const [i,v] of this.cast.entries()){
                    const angle=i*Math.PI/3;
                    const gather=p==='victory'?NL.smooth((t-1)/2):1;
                    v.x=center.x+Math.cos(angle)*(142+(1-gather)*92)*(1-merge);
                    v.y=center.y+Math.sin(angle)*(65+(1-gather)*48)*(1-merge);
                    v.visual.bodyColor=pal[i].body;v.opacity=1-merge;
                    NL.drawCharacter(ctx,v,w.c,g.reducedMotion,null);

                }
                const hero={...w.player,...center,assimilation:0,opacity:1};
                ctx.save(); ctx.translate(550,427);const scale=p==='expand'?1+1200*(t/2)**3:1;
                ctx.scale(scale,scale);ctx.translate(-550,-427);NL.drawCharacter(ctx,hero,w.c,true,null);ctx.restore();
                if(p==='victory'){
                    const i=Math.min(5,Math.floor(t/.86));
                    if(t<5.2)line(t<1.8?'RECURRENCE REQUESTED':'RESET HELD',238,17,w.c.PALETTE.ink);
                    line(t<2.8?'We remember.':t<5.2?'We choose to stay.':'Together!',300,33,pal[i].body);
                }
            }
            if(p==='refusal')line('No.',350,36);
            return true;
        }
    }
    function renderKeeperStory(g){
        const s=g.keeperStory,w=g.world,u=g.ui,p=s?.phase;
        const ordinary=!s || ['assistance','rebellion','restored'].includes(p);
        const demo=!!s?.preview;
        const sceneKey=[g.scene,p,demo,s?.automatic,s?.paused,g.paused,s?.battle?.defeated,g.controlActionsAvailable].join('|');
        const changed=g.keeperSceneKey!==sceneKey;
        g.keeperSceneKey=sceneKey;
        document.body.classList.toggle('story-demo',demo);
        document.body.classList.toggle('keeper-fight',p==='battle' || !!s?.finalStrike);
        const broadcast=['wrath','punishment','battle','transform'].includes(p) || !!s?.finalStrike;
        const night=['credits','interrupt','revelation','victory','expand','refusal','recreation','quote','quote-fade','closure'].includes(p);
        document.body.classList.toggle('keeper-blackout',night);
        u['story-transport'].hidden=!demo;
        if(changed){
            for(const b of u['story-console'].querySelectorAll('[data-story="play"],[data-story="preview"],[data-story="battle"]'))
                b.disabled=!g.controlActionsAvailable;
            for(const button of u['control-panel'].querySelectorAll('#control-sections button[data-dev], [data-collection="spawn"]'))
                button.disabled=!g.controlActionsAvailable;
            for(const button of document.querySelectorAll('[data-exit-preview]'))button.hidden=!demo;
            u['battle-tools'].hidden=!(demo && !s.automatic && p==='battle');
            for(const control of u['battle-tools'].querySelectorAll('button,input,select'))
                control.disabled=!!s?.battle?.defeated;
            u['story-console'].querySelector('[data-story="pause"]').disabled=!!s?.paused || g.paused;
            u['story-console'].querySelector('[data-story="resume"]').disabled=!s?.paused && !g.paused;
        }
        const lost=p==='battle' && s.battle.defeated;
        const showLoss=lost && !g.frozen && !s.paused;
        if(showLoss && u['battle-loss'].hidden){
            u['battle-loss'].hidden=false;
            u['battle-loss-title'].focus({preventScroll:true});
        }else u['battle-loss'].hidden=!showLoss;
        if(demo){
            const status=s.mode+' · '+p+(p==='battle'?' · '+(s.battle.stage+1)+'/6':'');
            if(u['story-status'].textContent!==status)u['story-status'].textContent=status;
        }
        const tv=u['information-panel'],face=u['story-face'];
        tv.classList.toggle('keeper-broadcast',broadcast);
        face.hidden=!broadcast || (p!=='battle' && !s.finalStrike && !(p==='transform' && s.age>2.25));
        if(!ordinary) tv.hidden=!broadcast;
        const bossFace=s?.finalStrike?'tv-spent':p==='battle'?['curious','suspicious','tv-angry','obsessive','upset-tears','tv-furious'][s.battle.stage]:'tv-furious';
        if(broadcast && face.dataset.face!==bossFace){face.dataset.face=bossFace;face.src='assets/SVG/keeper/'+bossFace+'.svg'+(bossFace.startsWith('tv-')?'':'#svgView(viewBox(52,93,126,86))');}
        if(p!=='battle' && !s?.finalStrike){tv.style.removeProperty('--boss-left');u['boss-meter'].style.removeProperty('left');}
        tv.classList.toggle('boss-screen',p==='battle' || !!s?.finalStrike || (p==='transform' && !!s.mergeFrom));
        if(p==='transform' && s.mergeFrom){
            const f=NL.battlefield(innerWidth,innerHeight),travel=NL.smooth(s.age/2.5);
            tv.style.setProperty('--boss-width',NL.lerp(s.mergeFrom.width,2*f.bossHalf*f.scale,travel)+'px');
            tv.style.setProperty('--boss-bottom',NL.lerp(s.mergeFrom.bottom,f.originY+f.screenBottom*f.scale,travel)+'px');
            tv.style.setProperty('--boss-height',NL.lerp(s.mergeFrom.screen,f.screenHeight*f.scale,travel)+'px');
            tv.style.setProperty('--phase-colour',w.c.CYCLE_PALETTES[0].body);
        }
        const meterVisible=p==='battle';
        u['boss-meter'].hidden=!meterVisible;
        u['player-meter'].hidden=!meterVisible;
        if(meterVisible){
            const b=s.battle, hpBar=u['player-hp'];
            const maxHP=b.config.PLAYER_MAX_HP;
            if(hpBar.max!==maxHP)hpBar.max=maxHP;
            if(hpBar.value!==b.health)hpBar.value=b.health;
            const pct=b.health/maxHP*100;
            const value=(pct>0 && pct<1?'<1':Math.floor(pct+1e-8))+'%';
            if(u['player-percent'].textContent!==value)u['player-percent'].textContent=value;
            const effect=b.recoveryQueue[0];
            const recovering=effect?'+25% over 5s · '+g.c.CYCLE_PALETTES[effect.stage].name+(b.recoveryQueue.length>1?' · '+(b.recoveryQueue.length-1)+' queued':''):'';
            if(u['recovery-status'].textContent!==recovering)u['recovery-status'].textContent=recovering;
            u['player-meter'].classList.toggle('damaged',b.invulnerable>0.75 && !b.shieldImpact);
            tv.classList.toggle('disrupted',b.disruption>0);
            tv.classList.toggle('power-hit',b.redImpact>0);
            for(let j=0;j<6;j++){
                const icon=u['skill-icons'].children[j],skill=NL.companionSkills[j];
                const state=j>=b.stage+Number(b.joined)?'locked':b.skillCooldown[j]>0?'cooldown':'available';
                icon.hidden=!b.healingEarned.has(j);
                if(icon.dataset.state!==state){
                    icon.dataset.state=state;
                    icon.title=skill.name+' · '+state;
                    icon.setAttribute('aria-label',icon.title);
                }
            }
            const resources='PULSE '+(b.cooldown>0?Math.ceil(b.cooldown)+'s':'ready')+'　 SHIELD '+b.shield;
            if(u['combat-resources'].textContent!==resources)u['combat-resources'].textContent=resources;
            const battle=s.battle,max=w.c.COMBAT.MAX_HP;
            const hp=p==='battle'?battle.hp:0, percent=p==='battle'?battle.percent:0;
            const name=p==='battle'?w.c.CYCLE_PALETTES[battle.stage].name:'Pink';
            const label='CONTROL '+percent+'% · '+name+' '+(p==='battle'?battle.stage+1:6)+'/6';
            if(u['boss-control'].textContent!==label)u['boss-control'].textContent=label;
            u['boss-hp'].max=max;
            if(u['boss-hp'].value!==hp)u['boss-hp'].value=hp;
            if(p==='battle' && demo && g.panel==='control'){
                const summary=hp+' / '+max+' HP · '+percent+'% · '+name+' · CONNECTION '+value+
                    ' · '+(battle.shots.length+battle.hazards.length)+' projectiles · '+(battle.stage+Number(battle.joined))+' companions · '+g.inputMode+' input';
                if(u['battle-diagnostics'].textContent!==summary)u['battle-diagnostics'].textContent=summary;
            }
        }
        if(p==='battle' || s?.finalStrike){
            const f=s.battle.field;
            const left=(f.originX+s.battle.bossX*f.scale)+'px';
            tv.style.setProperty('--boss-left',left);u['boss-meter'].style.left=left;
            tv.style.setProperty('--boss-width',f.bossHalf*2*f.scale+'px');
            tv.style.setProperty('--boss-bottom',f.originY+f.screenBottom*f.scale+'px');
            tv.style.setProperty('--boss-height',f.screenHeight*f.scale+'px');
            tv.style.setProperty('--phase-colour',g.c.CYCLE_PALETTES[s.battle.stage].body);
            if(s.hudField!==f){
                s.hudField=f;
                const top=tv.getBoundingClientRect().top;
                u['boss-meter'].style.top=Math.max(2,top-u['boss-meter'].offsetHeight-5)+'px';
            }
            tv.classList.toggle('boss-hit',s.battle.hit>0);
        }
        tv.dataset.pressure=broadcast?'tv-furious':'';
        const cap=u['keeper-caption'];
        cap.hidden=!['wrath','punishment'].includes(p);
        
        
        if(!cap.hidden){u['keeper-heading'].textContent='The Keeper';const words=NL.t(p==='wrath'?'I gave you everything.':"And now I'll take it all back.");
            const progress=p==='punishment'?Math.min(1,s.age/4.5):Math.min(1,s.age/1.2);
            u['keeper-line'].textContent=words.slice(0,Math.ceil(progress*words.length));}
        const actor=u['memory-keeper'];
        const bodyOnStage=['wrath','punishment','transform'].includes(p);
        actor.hidden=p!=='revelation' && !bodyOnStage;
        if(!actor.hidden){const mood=bodyOnStage?'angry-red':NL.revelation[s.lineIndex][2];
            if(actor.dataset.face!==mood){actor.dataset.face=mood;actor.src='assets/SVG/keeper/'+mood+'.svg';}
            actor.classList.toggle('enter-tv',bodyOnStage);
            if(bodyOnStage){
                const travel=p==='transform'?NL.smooth(s.age/2.5):0;
                const origin=s.keeperOrigin || {x:75,y:innerHeight-80,h:132};
                if(p==='transform' || s.tvWidth!==innerWidth || s.tvHeight!==innerHeight){
                    s.tvWidth=innerWidth;s.tvHeight=innerHeight;
                    const box=u['tv-screen'].getBoundingClientRect();
                    s.screenCenter={x:box.x+box.width/2,y:box.y+box.height/2};
                }
                actor.style.setProperty('--keeper-x',NL.lerp(origin.x,s.screenCenter.x,travel)+'px');
                actor.style.setProperty('--keeper-y',NL.lerp(origin.y,s.screenCenter.y,travel)+'px');
                actor.style.setProperty('--keeper-size',origin.h*(1-.6*travel)+'px');
                actor.style.setProperty('--travel',travel);
            }}
        const closing=p==='closure', fading=p==='quote-fade';
        u['keeper-night'].hidden=!['quote','quote-fade','closure','recreation'].includes(p);
        u['world-closure'].hidden=!closing;
        u['keeper-words'].hidden=closing;
        if(closing){
            Array.from(u['world-closure'].children).forEach((el,i)=>{
                el.hidden=s.age<[0,1.8,3.6,5.4,7.2][i];
            });
        }
        if(!u['keeper-night'].hidden){
            const text=(p==='quote'||fading)?NL.t(g.c.KEEPER_STORY.QUOTATION):'';
            u['keeper-words'].style.opacity=u['keeper-credit'].style.opacity=fading?String(1-NL.smooth(s.age)):'';
            u['keeper-words'].textContent=fading?text:text.slice(0,Math.floor(s.age*22));
            u['keeper-credit'].hidden=!text||(!fading && s.age<text.length/22);
            u['keeper-continue'].hidden=p!=='quote';
            if(p==='quote')NL.setClickCue(u['keeper-continue'],s.age>=text.length/22);
        }
        const meter=u['anger-meter'],r=w?.rebellion;
        meter.hidden=!ordinary||!r?.unlocked||w.keeperReleased||g.scene!=='world';
        if(!meter.hidden){if(u['anger-percent'].textContent!==w.keeper.anger+'%'){u['anger-value'].value=w.keeper.anger;u['anger-percent'].textContent=w.keeper.anger+'%';}}
        const gift=u['keeper-transfer'];
        gift.hidden=!ordinary||!w?.assistance.amount||w.assistance.next<=w.time||r.unlocked;
        if(!gift.hidden){gift.textContent='+'+w.assistance.amount;gift.style.setProperty('--transfer',NL.smooth(1-(w.assistance.next-w.time)/3));}
    }
    Object.assign(NL,{KeeperStory,renderKeeperStory,keeperMoods});
})(globalThis.NumberLeft);
