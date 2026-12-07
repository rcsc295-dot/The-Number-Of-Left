// GAME — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    class Game {
        constructor(c = NL.CONFIG) {
            this.c = c;
            this.canvas = document.getElementById('stage');
            this.ctx = this.canvas.getContext('2d');
            if (!this.ctx) {
                document.getElementById('hint').textContent =
                    'Canvas 2D is unavailable.';
                return;
            }
            this.input = new NL.Input();
            this.dev = new NL.DeveloperControls(this);
            this.discoveryQueue=[];this.discoveryTime=0;
            this.discoveredEndings = new Set();
            this.keeperStory = null;
            this.scene = 'title';
            this.demo = null;
            this.instructionDemoTime = 0;
            this.endingReturnElapsed = 0;
            this.quote = null;
            this.world = null;
            this.ending = null;
            this.endKind = null;
            this.paused = false;
            this.panel = null;
            this.last = null;
            this.frameCount = 0;
            this.reducedMotion = matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches;
            // DOM ELEMENTS — cached once; controls are bound once below.
            this.ui = {};
            for (const el of document.querySelectorAll('[id]')) {
                this.ui[el.id] = el;
            }
            this.ui['journal-panel']=this.ui['achievements-screen'];
            this.ui['opening-epigraph'].textContent = '“'+c.OPENING_QUOTE+'” — '+c.OPENING_QUOTE_AUTHOR+', '+c.OPENING_QUOTE_SOURCE;
            this.ui['reunion-objective'].textContent = NL.meetingObjective;
            this.ui['friend-rule'].textContent = c.FRIEND_ENCOUNTER_THRESHOLD;
            this.ui['quote-text'].textContent = c.OPENING_QUOTE;
            this.ui['quote-author'].textContent = c.OPENING_QUOTE_AUTHOR;
            this.ui['quote-source'].textContent = c.OPENING_QUOTE_SOURCE;
            this.ui['held-segments'].innerHTML = '<i></i>'.repeat(
                c.HELD_METER_SEGMENTS
            );
            this.dialogue = new NL.Dialogue(this);
            this.collection = new NL.CharacterCollection(this);
            this.onEncounter = view=>this.collection.encounter(view);
            this.collection.bind();
            NL.bindLocalization(this);
            this.buildControlPanel();
            this.bind();
            this.fit();
            this.syncUI();
            this.frame = this.frame.bind(this);
            requestAnimationFrame(this.frame);
        }

        get frozen() {
            return (
                this.paused ||
                this.panel === 'memory' || this.panel === 'instructions' || this.panel === 'battle-instructions' ||
                this.panel === 'create-guide' || this.panel === 'journal' || this.panel === 'credits'
            );
        }

        get inputMode() {
            if (this.dialogue?.line || !this.playing || this.panel || document.hidden) return 'cinematic';
            return this.keeperStory?.phase === 'battle' ? 'combat' : 'world';
        }

        get controlActionsAvailable() {
            return !!this.keeperStory?.preview || (!!this.world && !this.keeperStory && this.scene==='world' &&
                !this.world.endingTriggered && !this.world.sixSevenProgress.pending);
        }

        get playing() {
            return (
                (!this.keeperStory || this.keeperStory.acceptsInput) &&
                this.scene === 'world' &&
                !this.frozen &&
                (!this.panel || this.panel === 'control') &&
                !this.world.endingTriggered &&
                this.world.cycle.phase === 'idle' &&
                !this.world.sixSevenProgress.pending
            );
        }

        startQuote() {
            this.input.clear();
            this.paused = false;
            this.panel = null;
            this.quote = new NL.QuoteScene(this.c);
            this.scene = 'quote';
            this.syncUI();
            this.canvas.focus();
        }

        start() {
            if (this.scene === 'title') {
                this.discoveredEndings.clear();
                NL.startMeeting(this);
            }
        }

        returnToTitle() {
            this.dialogue.close();
            if (this.keeperStory) {
                const preview = this.keeperStory.mode !== 'normal';
                this.keeperStory.exit();
                if (preview) return;
            }
            this.dev.original = null;
            this.discoveryQueue=[];this.discoveryTime=0;this.ui['discovery-toast'].hidden=true;
            this.input.releaseAll();
            this.demo = null;
            this.instructionDemoTime = 0;
            this.endingReturnElapsed = 0;
            this.world = null;
            this.ending = null;
            this.quote = null;
            this.scene = 'title';
            this.endKind = null;
            this.paused = false;
            this.panel = null;
            this.dev.selectedId = null;
            this.dev.message =
                'Developer actions bypass the encounter economy.';
            this.selectSignature = null;
            this.ui.announcement.textContent = '';
            this.ui['dev-held'].value = '0';
            this.ui['dev-total'].value = '0';
            this.last = null;
            this.syncUI();
            this.ui.start.focus();
        }

        playGameplayDemo() {
            this.quote = null;
            this.demo = { time: 0 };
            this.scene = 'demo';
            this.input.clear();
            this.syncUI();
            this.canvas.focus();
        }

        skipGameplayDemo() {
            if (this.scene === 'demo' && !this.frozen && !this.panel) {
                this.beginWorld();
            }
        }

        resetGameplayState(preserveTutorial = true) {
            const history =
                preserveTutorial && this.world
                    ? new Set(this.world.hints.seen)
                    : null;
            const tutorial =
                preserveTutorial && this.world
                    ? { ...this.world.tutorial }
                    : null;
            this.input.releaseAll();
            this.discoveryQueue.length=0;
            this.discoveryTime=0;
            this.ui['discovery-toast'].hidden=true;
            this.world = new NL.World(this.c);
            this.informationSignature = null;
            if (history) {
                this.world.hints.seen = history;
                this.world.hints.queue = [];
                this.world.tutorial = tutorial;
            }
            this.ending = null;
            this.endKind = null;
            this.endingReturnElapsed = 0;
            this.quote = null;
            this.demo = null;
            this.paused = false;
            this.panel = null;
            this.last = null;
            this.dev.selectedId = null;
            this.dev.message =
                'Developer actions bypass the encounter economy.';
            this.selectSignature = null;
            this.ui['dev-held'].value = '0';
            this.ui['dev-total'].value = '0';
            this.ui.announcement.textContent = '';
        }

        returnDirectlyToGameplay() {
            if (this.keeperStory) {
                const preview = this.keeperStory.mode !== 'normal';
                this.keeperStory.exit();
                if (preview) return;
            }
            if (this.dev.original) { this.dev.restoreWorld(); return true; }
            this.discoveredEndings.clear();
            this.resetGameplayState(true);
            this.beginWorld(true);
            return true;
        }

        beginWorld(force = false) {
            if (!force && this.scene !== 'demo') {
                return;
            }
            this.quote = null;
            this.paused = false;
            if (!this.world) {
                this.resetGameplayState(false);
            }
            this.demo = null;
            this.scene = 'world';
            this.world.openingFade = true;
            this.input.clear();
            this.syncUI();
            if (!this.panel) {
                this.canvas.focus();
            }
        }

        ensureWorld() {
            if (!this.world) {
                this.beginWorld(true);
            }
            return this.world;
        }

        checkEndings() {
            const w = this.world;
            if (!w) {
                return;
            }
            NL.checkTakenEnding(w);
            NL.checkSixSevenEnding(w);
            if (
                !w.endingTriggered ||
                this.scene === 'ending' ||
                this.scene === 'end'
            ) {
                return;
            }
            this.endKind = w.endingTriggered;
            this.ending = this.endKind === 'time' ? new NL.TimeEnding(w) : null;
            this.scene = 'ending';
            this.paused = false;
            if (this.panel !== 'control') this.panel = null;
            this.input.clear();
            this.syncUI();
        }

        resetEnding(kind) {
            if (this.scene === 'ending') {
                throw new RangeError(
                    'This ending is still playing. Use Restart to begin a new playthrough.'
                );
            }
            const w = this.ensureWorld();
            if (w.endingTriggered && w.endingTriggered !== kind) {
                throw new RangeError(
                    'Reset the active ending first, or Restart.'
                );
            }
            w.completedEndings.delete(kind);
            if (kind === 'time') {
                w.player.totalTaken = 0;
                w.collectedIds.clear();
            }
            if (kind === 'family' || w.endingTriggered === 'time') {
                w.family.reset();
            }
            w.endingTriggered = null;
            w.spawningEnabled = true;
            w.player.visual.scale = 1;
            w.player.x = this.c.WIDTH / 2;
            w.player.y = NL.environment(this.c).y + 12;
            w.player.vx = w.player.vy = 0;
            w.player.moveTarget = null;
            w.sixSeven = null;
            for (const v of w.views.values()) {
                if (!v.data.permanentlyGone) {
                    v.opacity = 1;
                }
            }
            for (const d of w.population
                .filter(
                    (d) =>
                        !d.active &&
                        !d.permanentlyGone &&
                        d.lifeStatus === 'present'
                )
                .slice(
                    0,
                    Math.max(
                        0,
                        this.c.INITIAL_VISIBLE -
                            [...w.views.values()].filter(
                                (v) => v.data.kind === 'person'
                            ).length
                    )
                )) {
                w.recurrence.arrive(d, true);
            }
            this.ending = null;
            this.endKind = null;
            this.endingReturnElapsed = 0;
            this.ui['dev-held'].value = String(w.player.heldEncounters);
            this.ui['dev-total'].value = String(w.collectedIds.size);
            this.scene = 'world';
            this.quote = null;
            this.paused = false;
            this.input.clear();
            this.syncUI();
        }

        queueDiscovery(kind,preview=false) {
            this.discoveryQueue.push({kind,preview,remaining:NL.ENDING_DEFINITIONS.length-this.discoveredEndings.size});
        }

        recordDiscovery(kind) {
            if (
                !this.world.developmentUsed &&
                !this.discoveredEndings.has(kind) &&
                NL.ENDING_DEFINITIONS.some((ending) => ending.id === kind)
            ) {
                this.discoveredEndings.add(kind);
                this.queueDiscovery(kind);
            }
            this.world.completedEndings.add(kind);
            this.world.television.completion = {
                text: NL.ENDING_DEFINITIONS.find(ending=>ending.id===kind).name + ' · complete',
                until: this.world.time + 5
            };
        }

        finishEnding(kind) {
            this.recordDiscovery(kind);
            if (kind === 'time') {
                this.resumeAfterEnding();
                if ((!this.world.developmentUsed || this.world.rehearsingNarrative) && !this.world.rebellion.unlocked && !this.world.keeperReleased)
                    new NL.KeeperStory(this, 'normal');
                return;
            }
            this.scene = 'end';
            this.endKind = kind;
            this.endingReturnElapsed = 0;
            this.input.clear();
            this.syncUI();
        }

        resumeAfterEnding() {
            const w = this.world, saved = w.endingSnapshot;
            if (this.endKind === 'time') {
                saved.player.x = w.player.x;
                saved.player.y = w.player.y;
            }
            Object.assign(w.player, saved.player, { vx: 0, vy: 0, moving: false, moveTarget: null });
            if (this.endKind === 'family') {
                w.family.reset();
                w.television.familyUntil=0;
                w.selected = null;
            }
            for (const letter of this.endKind === 'family' ? [] : saved.letters) {
                const data = w.family.letters.find((d) => d.id === letter.id);
                data.state = letter.state;
                const view = w.views.get(letter.id);
                if (view && letter.view) Object.assign(view, letter.view);
            }
            w.spawningEnabled = saved.spawningEnabled;
            w.family.nextSpawnAt = w.completedEndings.has('family') ? Infinity : saved.familyNextSpawn;
            w.family.event = 'idle';
            w.endingTriggered = null;
            w.endingSnapshot = null;
            w.sixSeven = null;
            if (this.endKind === 'six-seven') NL.resetSixSevenProgress(w);
            NL.setEpiloguePlaces(w,false);
            this.ending = null;
            this.endKind = null;
            this.endingReturnElapsed = 0;
            this.scene = 'world';
            this.input.releaseAll();
            this.informationSignature = null;
            this.syncUI();
        }

        endingFade() {
            return NL.smooth(
                (this.endingReturnElapsed - this.c.ENDING_RETURN.HOLD_SECONDS) /
                    this.c.ENDING_RETURN.FADE_SECONDS
            );
        }

        setPaused(value) {
            if (
                !['world', 'quote', 'demo', 'ending', 'end'].includes(
                    this.scene
                )
            ) {
                return;
            }
            this.paused = value;
            if (value) {
                this.stopClickMovement();
            }
            this.input.releaseAll();
            if(this.keeperStory?.phase==='battle')this.keeperStory.battle.destination=null;
            this.syncUI();
            if (!this.panel) {
                (value ? this.ui.resume : this.canvas).focus();
            }
        }

        showPanel(name) {
            if(this.panel===name){this.closePanel();return;}
            if(name==='create-guide'){
                if(!this.world?.keeperReleased)return;
                this.createReturn=this.panel;
                this.instructionDemoTime=0;
            }
            if(name==='instructions' && this.keeperStory?.phase==='battle')name='battle-instructions';
            this.input.releaseAll();
            this.stopClickMovement();
            if(this.keeperStory?.phase==='battle')this.keeperStory.battle.destination=null;
            this.panel = name;
            if(this.panel==='instructions'){
                this.instructionDemoTime=0;
                this.ui['instructions-finish'].textContent=this.scene==='world-guide'||this.keeperStory?.phase==='assistance'?'Enter the world':'Back';
            }
            if(this.panel==='battle-instructions')
                this.ui['battle-instructions-finish'].textContent=this.keeperStory?.phase==='battle'?
                    (this.keeperStory.briefed?'Resume battle':'Start battle'):'Back';
            this.syncUI();
            const focusTarget = this.panel === 'create-guide' ? this.ui['create-guide-title'] :
                this.ui[`${this.panel}-panel`].querySelector('button');
            focusTarget.focus({preventScroll:true});
        }

        closePanel() {
            this.panel=null;
            this.input.releaseAll();
            this.syncUI();
            const target=this.paused ? this.ui.resume : this.dialogue.line ? this.ui['dialogue-next'] : this.canvas;
            target.focus({preventScroll:true});
        }

        update(dt) {
            if(this.dialogue.line){
                if(!this.frozen && !this.panel && !document.hidden && !this.keeperStory?.paused){
                    if(this.scene==='first-meeting')NL.animateMeeting(this,dt);
                    this.dialogue.tick(dt);
                }
                this.input.endFrame();return;
            }
            this.collection.tick(dt);
            if (['instructions','create-guide'].includes(this.panel) && !document.hidden)this.instructionDemoTime += dt;
            if (this.frozen || document.hidden) {
                this.input.endFrame();
                return;
            }
            const toast=this.ui['discovery-toast'];
            const canAnnounce=(this.scene==='world' || this.scene==='end') && (!this.keeperStory || ['credits','restored'].includes(this.keeperStory.phase))
                && (!this.panel || this.panel==='control');
            if(canAnnounce && this.discoveryQueue.length && this.discoveryTime<=0){
                const item=this.discoveryQueue.shift(),entry=NL.ENDING_DEFINITIONS.find(e=>e.id===item.kind);
                toast.querySelector('small').textContent=item.preview?'Achievement preview':'Achievement unlocked';
                toast.querySelector('i').className='achievement-icon '+entry.icon;
                toast.querySelector('strong').textContent=entry.name;
                toast.querySelector('span').textContent=item.remaining+' achievement'+(item.remaining===1?'':'s')+' remaining';
                this.discoveryTime=5;toast.dataset.preview=String(item.preview);
            }
            if(canAnnounce)this.discoveryTime=Math.max(0,this.discoveryTime-dt);
            toast.hidden=!canAnnounce || this.discoveryTime<=0;
            toast.classList.toggle('leaving',this.discoveryTime<.4);
            if (this.keeperStory && this.keeperStory.phase !== 'restored') {
                this.keeperStory.update(dt);
                this.input.endFrame();
                return;
            }
            if (this.keeperStory?.paused) { this.input.endFrame(); return; }
            if (this.scene === 'quote') {
                this.quote.update(dt);
                if (this.quote.time >= this.quote.duration) {
                    this.quote = null;
                    NL.startMeeting(this);
                }
            } else if (this.scene === 'first-meeting') {
                NL.updateMeeting(this,dt);
            } else if (this.scene === 'demo') {
                this.input.clear();
                this.demo.time += dt;
                if (this.demo.time >= this.c.DEMO_SECONDS) {
                    this.beginWorld();
                }
            } else if (this.scene === 'world') {
                if (!this.playing) {
                    this.input.clear();
                }
                if (this.frameCount % 6 === 0) this.updateSpawnAreas();
                this.world.keeperObserving = !this.panel && !document.hidden;
                this.world.update(
                    dt,
                    this.input,
                    0,
                    true,
                    this.playing && !this.panel && !this.keeperStory ? this.onEncounter : null
                );
                const signal = this.world.actionSignal;
                if (signal) {
                    this.ui.announcement.textContent = `${signal.action}. ${signal.data.encountersLeft} left. ${this.world.player.heldEncounters} held.`;
                }
                if (
                    this.world.cycle.phase === 'idle' &&
                    (!this.panel || this.panel === 'control')
                ) {
                    NL.updateContextHints(this.world, dt);
                }
                if (this.world.cycle.phase === 'idle')
                    NL.updateNarrativePresentation(this.world, dt);
                this.checkEndings();
            } else if (this.scene === 'ending') {
                this.input.clear();
                if (this.endKind === 'family') {
                    this.world.family.update(dt);
                    if (this.world.family.event === 'complete') {
                        this.finishEnding('family');
                    }
                } else if (this.endKind === 'six-seven') {
                    if (NL.updateSixSevenEnding(this.world, dt)) {
                        this.finishEnding('six-seven');
                    }
                } else if (this.endKind === 'time') {
                    this.ending.update(dt);
                    if (this.ending.complete) {
                        this.finishEnding('time');
                    }
                }
            } else if (this.scene === 'end') {
                this.input.clear();
                const timing = this.c.ENDING_RETURN;
                // Hold the completed ending, then reuse the existing fresh-world transition.
                this.endingReturnElapsed = Math.min(
                    this.endingReturnElapsed + dt,
                    timing.HOLD_SECONDS + timing.FADE_SECONDS
                );
                if (
                    this.endingReturnElapsed >=
                    timing.HOLD_SECONDS + timing.FADE_SECONDS
                )
                    this.resumeAfterEnding();
            }
            this.input.endFrame();
        }

        frame(timestamp) {
            const elapsed=this.last===null?0:Math.max(0,(timestamp-this.last)/1000);
            this.last=timestamp;
            this.frameCount++;
            if(this.scene==='first-meeting' && !this.frozen && !document.hidden){
                // Substep long visible frames so collisions and the cut both follow active time.
                let remaining=Math.min(elapsed,27);
                while(remaining>0 && this.scene==='first-meeting'){
                    const dt=Math.min(remaining,this.c.MAX_DELTA);
                    this.update(dt);
                    remaining-=dt;
                }
            }else this.update(Math.min(elapsed,this.c.MAX_DELTA));
            this.render();
            requestAnimationFrame(this.frame);
        }
    }
    Object.assign(NL, { Game });
})();
