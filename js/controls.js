// CONTROLS — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});

    Object.assign(NL.Game.prototype, {
        moveToClick(event) {
            if(this.dialogue.line)return;
            if(this.scene==='first-meeting'){
                const lesson=this.meetingScene?.lesson;
                if(lesson && lesson.completedAt===null && event.type==='pointerdown' && event.button===0 && !this.panel && !this.frozen){
                    const r=this.canvas.getBoundingClientRect();
                    this.meetingScene.destination=NL.meetingDestination(this.meetingScene,{
                        x:(event.clientX-r.left-this.offsetX)/this.scale,y:(event.clientY-r.top-this.offsetY)/this.scale});
                    this.canvas.focus();
                }
                return;
            }
            if (!this.playing || this.panel || (event.type!=='pointermove' && event.button !== 0)) {
                return;
            }
            if(event.type==='pointermove' && this.inputMode!=='combat')return;
            const rectangle = this.canvas.getBoundingClientRect();
            const x =
                (event.clientX - rectangle.left - this.offsetX) / this.scale;
            const y =
                (event.clientY - rectangle.top - this.offsetY) / this.scale;
            if(this.keeperStory?.phase==='battle'){
                const battle=this.keeperStory.battle;
                const f=battle.field;
                battle.destination={x:NL.clamp((event.clientX-rectangle.left-f.originX)/f.scale,f.left+12,f.right-12),
                    y:NL.clamp((event.clientY-rectangle.top-f.originY)/f.scale,f.minY,f.maxY)};
                if(event.type==='pointerdown')this.canvas.focus();
                return;
            }
            const bounds = this.world.bounds;
            if (
                x < bounds.left ||
                x > bounds.right ||
                y < bounds.top ||
                y > bounds.bottom
            ) {
                return;
            }
            this.world.player.moveTarget = NL.keepInEnvironment(this.world, {
                x,
                y
            });
            this.canvas.focus();
        },

        stopClickMovement() {
            if (this.world) {
                this.world.player.moveTarget = null;
                this.world.player.vx = 0;
                this.world.player.vy = 0;
            }
        },

        bind() {
            NL.bindInformationPanel(this);
            const exitPreview=()=>{
                if(!this.keeperStory?.preview)return false;
                this.keeperStory.exit();
                return true;
            };
            for(const button of document.querySelectorAll('[data-exit-preview]'))button.onclick=exitPreview;
            this.ui['review-create'].onclick=()=>this.showPanel('create-guide');
            this.ui['create-guide-panel'].oncancel=e=>{
                e.preventDefault();
                exitPreview();
            };
            this.ui['create-guide-finish'].onclick=()=>{
                this.panel=this.createReturn || null;
                this.createReturn=null;
                this.input.releaseAll();
                this.syncUI();
                (this.panel==='instructions'?this.ui['review-create']:this.panel==='control'?this.ui.control:this.canvas).focus();
            };
            NL.guideFigure=new Image();NL.guideFigure.src='assets/SVG/characters/person.svg';
            NL.guideMouse=new Image();NL.guideMouse.src='assets/SVG/ui/mouse-control.svg';
            for(const name of ['instructions','battle-instructions']){
                const finish=()=>{
                    const initialWorld=this.scene==='world-guide',story=this.keeperStory;
                    this.panel=this.guideReturn||null;this.guideReturn=null;
                    this.input.releaseAll();
                    if(story?.phase==='battle')story.briefed=true;
                    if(initialWorld){
                        this.beginWorld(true);
                        this.world.openingFade=false;
                        this.world.reunionCueUntil=this.world.time+3.2;
                    } else {this.syncUI();(this.panel?this.ui.control:this.canvas).focus();}
                };
                this.ui[name+'-finish'].onclick=finish;
                this.ui[name+'-panel'].oncancel=e=>{
                    e.preventDefault();
                    if(exitPreview())return;
                    if(this.scene!=='world-guide' && !(this.keeperStory?.phase==='battle'&&!this.keeperStory.briefed))finish();
                };
            }
            for(const button of document.querySelectorAll('[data-guide]'))button.onclick=()=>{
                this.guideReturn='control';this.showPanel(button.dataset.guide);
            };
            for(const [index,skill] of NL.companionSkills.entries()){
                this.ui['skill-preview'].add(new Option(skill.name,index));
                const icon=document.createElement('span');
                icon.setAttribute('role','img');
                icon.setAttribute('aria-label',skill.name);
                icon.style.setProperty('--skill-colour',this.c.CYCLE_PALETTES[index].outline);
                icon.innerHTML=NL.skillMark(skill,'hud-'+skill.icon);
                this.ui['skill-icons'].append(icon);
            }
            this.ui['battle-life'].max=this.ui['battle-life'].value=this.c.COMBAT.PLAYER_MAX_HP;
            for (const [i, palette] of this.c.CYCLE_PALETTES.entries())
                this.ui['story-jump'].add(new Option(palette.name, i));
            this.ui['story-console'].onclick = (event) => {
                const diagnostic=event.target.closest('[data-combat]')?.dataset.combat;
                if(diagnostic){
                    const story=this.keeperStory;
                    if(story?.mode!=='interactive' || story.phase!=='battle' || story.battle.defeated)return;
                    const b=story.battle, cfg=b.config;
                    const field=this.ui[diagnostic==='set-hp'?'battle-hp':'battle-life'];
                    if(diagnostic.startsWith('set-') && (!field.value || !field.reportValidity()))return;
                    if(diagnostic==='set-hp'){
                        b.hp=NL.clamp(field.valueAsNumber,b.floor+(b.stage===5 && !b.joined?1:0),b.floor+cfg.MAX_HP/6);
                        b.hitKeeper(0,true);
                    } else if(diagnostic==='set-life' || diagnostic==='defeat'){
                        const life=diagnostic==='defeat'?0:field.valueAsNumber;
                        b.setHealth(life);
                    } else if(diagnostic==='reset-life'){
                        b.setHealth(cfg.PLAYER_MAX_HP);
                    } else if(diagnostic==='heal-preview' || diagnostic==='heal-overlap'){
                        story.startPhase=0;
                        story.enter('battle');
                        const fresh=story.battle;
                        fresh.setHealth(cfg.PLAYER_MAX_HP*.4);
                        fresh.recruit();
                        if(diagnostic==='heal-overlap'){
                            fresh.hitKeeper(cfg.MAX_HP/6,true);
                            fresh.recruit();
                        }
                    } else if(diagnostic==='ability'){
                        const i=Number(this.ui['skill-preview'].value);
                        story.startPhase=i;story.enter('battle');
                        const test=story.battle;test.recruit();test.skillCooldown.fill(60);test.skillCooldown[i]=0;
                        if(i===0 || i===3)test.hazards.push({x:test.p.x+32,y:test.p.y-32,vx:0,vy:40,shape:'round',ink:'#e59488',r:7,age:0,curve:0});
                    } else if(diagnostic==='player-shot'){
                        b.shots.push({x:b.bossX,y:b.field.screenBottom+10,vx:0,vy:-395,player:true,colour:'#202a24'});
                    } else if(diagnostic==='hit'){
                        b.invulnerable=0;b.hitPlayer();
                    } else if(diagnostic==='shield'){
                        b.shield=cfg.FAMILY_SHIELD;b.shieldImpact=0;
                    } else if(diagnostic==='enemy-shot'){
                        b.invulnerable=0;b.hazards.push({x:b.p.x,y:b.p.y-12,vx:0,vy:30,owner:'keeper',shape:'round',r:7,age:0,curve:0,ink:'#e59488'});
                    } else if(diagnostic==='recruit')b.recruit();
                    else if(diagnostic==='threshold')b.hitKeeper(cfg.MAX_HP,true);
                    else if(diagnostic==='victory'){
                        b.startStage(5);b.hp=1;b.recruit();b.hitKeeper(cfg.PLAYER_DAMAGE,true);
                    }
                    return;
                }
                const action = event.target.closest('[data-story]')?.dataset.story;
                if (!action) return;
                const story = this.keeperStory;
                if (action==='restore') {exitPreview();return;}
                if (['pause','resume'].includes(action)) {
                    if(!story?.preview)return;
                    story.paused=action==='pause';
                    if(!story.paused)this.paused=false;
                    this.input.releaseAll();
                    this.syncUI();
                    return;
                }
                if(!this.controlActionsAvailable)return;
                const restart=action==='restart';
                if(restart && !story?.preview)return;
                const mode=restart?story.mode:action==='play'?this.ui['story-speed'].value:'interactive';
                const phase=restart?story.entry:action==='battle'?'battle':action==='play'?'opening':this.ui['story-segment'].value;
                exitPreview();
                if(!this.controlActionsAvailable)return;
                const settings=phase==='battle'?{
                    stage:Number(this.ui['story-jump'].value),
                    rewards:[...this.ui['battle-settings'].querySelectorAll('[data-reward]:checked')].map(box=>box.dataset.reward)
                }:null;
                new NL.KeeperStory(this,mode,phase,settings);

                if(this.panel==='control')this.closePanel();
            };
            this.ui['battle-loss'].onclick=event=>{
                const button=event.target.closest('button'), story=this.keeperStory;
                if(!button || story?.phase!=='battle' || !story.battle.defeated)return;
                this.panel=null;
                this.paused=story.paused=false;
                if(button.id==='battle-retry'){
                    story.startPhase=0;story.briefed=true;
                    if(story.automatic){story.automatic=false;story.mode='interactive';story.rate=1;}
                    story.enter('battle');
                    this.canvas.focus();
                }else{
                    const preview=story.mode!=='normal' || story.world.developmentUsed;
                    story.exit();
                    if(preview)this.dev.original ||= this.world;
                    if(!preview)this.discoveredEndings.clear();
                    this.resetGameplayState(false);
                    this.world.rehearsingNarrative=preview;
                    this.world.developmentUsed=preview;
                    this.startQuote();
                }
            };
            this.ui['keeper-night'].addEventListener('click', event => {
                if(event.button!==0 || this.keeperStory?.phase!=='quote')return;
                event.stopPropagation();
                this.keeperStory.continueQuote();
            });
            this.ui['connection-card'].oncancel = event => {
                event.preventDefault();
                exitPreview();
            };
            this.ui['connection-next'].onclick = () => this.keeperStory?.battle?.advanceIntroduction();

            this.ui['enter-your-world'].onclick = () => {
                const s=this.keeperStory;
                if(s?.phase==='closure' && !s.paused && !this.frozen && !this.ui['enter-your-world'].hidden)s.enter('restored');
            };
            this.ui['memory-panel'].oncancel=e=>{e.preventDefault();this.showPanel('memory');};
            this.ui.start.onclick = () => this.start();
            this.ui['replay-controls'].onclick = () => { this.instructionDemoTime = 0; };
            this.ui['open-background-story'].onclick = () => {
                this.scene = 'background-story';
                this.syncUI();
                this.ui['background-story-title'].focus();
            };
            this.ui['background-story-home'].onclick = () => {
                this.returnToTitle();
                this.ui['open-background-story'].focus();
            };
            this.ui['open-achievements'].onclick = () => {
                this.scene = 'achievements';
                this.syncUI();
                this.ui['achievements-title'].focus();
            };
            this.ui['achievements-home'].onclick = () => {
                if(this.panel==='journal'){this.showPanel('journal');return;}
                this.returnToTitle();
                this.ui['open-achievements'].focus();
            };
            this.ui['quote-skip'].onclick = () => {
                if (this.scene === 'quote' && !this.frozen && !this.panel) {
                    this.quote.skip();
                }
            };
            this.ui['restart-pause'].onclick = () =>
                this.returnDirectlyToGameplay();
            this.ui['demo-skip'].onclick = () => this.skipGameplayDemo();
            this.ui['home-pause'].onclick = () => this.returnToTitle();
            this.ui['restart-end'].onclick = () =>
                this.returnDirectlyToGameplay();
            this.ui['home-end'].onclick = () => this.returnToTitle();
            this.ui['epilogue-places'].onclick = () => {
                if (this.ui['epilogue-places'].hidden) return;
                NL.setEpiloguePlaces(this.world,!this.world.places.active);
                this.setPaused(false);
            };
            this.ui.resume.onclick = () => this.setPaused(false);
            this.ui.pause.onclick = () => this.setPaused(!this.paused);
            for (const button of document.querySelectorAll('[data-panel]')) {
                button.onclick = () => this.showPanel(button.dataset.panel);
            }
            for (const button of document.querySelectorAll(
                '[data-close-panel]'
            )) {
                button.onclick = () => this.closePanel();
            }
            this.ui['leave-test-world'].onclick = () => this.dev.restoreWorld();
            this.ui['control-sections'].addEventListener('click', (e) => {
                const button = e.target.closest('[data-dev]');
                if (button) {
                    this.dev.run(button.dataset.dev);
                }
            });
            this.ui['selected-person'].onchange = (e) => {
                this.dev.selectedId = e.target.value || null;
                this.refreshPanels();
            };
            this.canvas.addEventListener('pointerdown', (event) =>
                this.moveToClick(event)
            );
            this.canvas.addEventListener('pointermove',e=>this.moveToClick(e));
            addEventListener('resize', () => this.fit());
            addEventListener('keydown', (e) => this.keyDown(e));
            addEventListener('keyup', (e) => this.input.up(e.code));
            const clearFocusInput = () => {
                this.last = null;
                if(this.meetingScene)this.meetingScene.destination=null;
                this.input.releaseAll();
                this.stopClickMovement();
                if (this.keeperStory?.phase === 'battle') this.keeperStory.battle.destination = null;
            };
            addEventListener('blur', clearFocusInput);
            addEventListener('focus', () => { this.last = null; });
            document.addEventListener('visibilitychange', clearFocusInput);
            addEventListener('pageshow', clearFocusInput);
        },

        keyDown(e) {
            if (this.ui['connection-card'].open) return;
            if(this.dialogue.line && !this.panel && !this.paused){
                if (e.code === 'Enter') {
                    e.preventDefault();
                    if (!e.repeat) this.dialogue.advance();
                } else if (e.code === 'Escape' && this.scene === 'world') {
                    e.preventDefault();
                    this.setPaused(true);
                }
                return;
            }
            if(this.scene==='first-meeting' && !this.panel && !this.frozen && !document.hidden){
                const lesson=this.meetingScene?.lesson;
                const move=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.code);
                const transfer=e.code==='KeyJ'?'take':e.code==='KeyK'?'give':null;
                if(move||transfer)e.preventDefault();
                if(lesson && lesson.completedAt===null && (move || transfer===lesson.type)){
                    this.input.down(e.code,e.repeat,'world');
                }
                return;
            }
            if(this.scene==='collection'){if(e.code==='Escape'){e.preventDefault();this.ui['collection-home'].click();}return;}
            if(['instructions','battle-instructions','create-guide'].includes(this.panel))return;
            if (e.code === 'Space' && !e.target.closest?.('button,input,select,summary')) e.preventDefault();
            if(e.code==='Enter' && this.keeperStory?.phase==='quote' && !this.panel && !this.frozen){
                e.preventDefault();if(!e.repeat)this.keeperStory.continueQuote();return;
            }
            if (e.code === 'Tab' && (this.panel || this.paused)) {
                this.trapFocus(e);
                return;
            }
            const native = e.target.closest?.('button,a,input,select,summary');
            const gameplayKeys = !native && !this.panel;
            if (
                this.playing &&
                gameplayKeys &&
                [
                    'KeyW',
                    'KeyA',
                    'KeyS',
                    'KeyD',
                    'ArrowUp',
                    'ArrowLeft',
                    'ArrowDown',
                    'ArrowRight'
                ].includes(e.code)
            ) {
                this.world.player.moveTarget = null;
            }
            if (gameplayKeys && e.code.startsWith('Arrow')) {
                e.preventDefault();
            }
            if (
                !this.input.down(e.code, e.repeat, gameplayKeys ? this.inputMode : 'cinematic')
            ) {
                return;
            }
            if (
                this.scene === 'quote' &&
                !this.frozen &&
                !this.panel &&
                !native &&
                e.code === 'Enter'
            ) {
                this.quote.skip();
            }
            if (this.scene === 'demo' && !native && e.code === 'Enter') {
                this.skipGameplayDemo();
            }
            if (e.code === 'Escape') {
                if (this.panel) {
                    this.closePanel();
                } else {
                    this.setPaused(!this.paused);
                }
            }
        },

        trapFocus(e) {
            const panel = this.panel
                ? this.ui[`${this.panel}-panel`]
                : this.ui['pause-screen'];
            const items = [
                ...panel.querySelectorAll('button,a,input,select,summary')
            ];
            items.push(this.ui.control,this.ui.pause);
            const available=items.filter(el=>el.getClientRects().length && !el.disabled &&
                getComputedStyle(el).visibility==='visible');
            if(!available.length)return;
            const index=available.indexOf(document.activeElement);
            e.preventDefault();
            const offset=e.shiftKey?-1:1;
            const next=index<0?(e.shiftKey?available.length-1:0):(index+offset+available.length)%available.length;
            available[next].focus();
        }
    });
})();
