// DEVELOPER — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function developmentMode() {
        return (
            NL.CONFIG.DEBUG ||
            (typeof location !== 'undefined' &&
                new URLSearchParams(location.search).get('dev') === '1')
        );
    }
    const CONTROL_SECTIONS = [
        ['People', [
            ['spawn', 'Spawn stranger'], ['keeper-group', 'Invite six ordinary people'], ['family-person-Father', 'Bring Father'],
            ['family-person-Mother', 'Bring Mother']
        ]],
        ['Player & world', [
            ['held-set', 'Set time held'], ['collection-set', 'Set collection'],
            ['power-lock', 'Disable J / K'], ['power-restore', 'Restore J / K'], ['restart', 'Reset world']
        ]],
        ['Keeper', [['mood-set', 'Set mood'], ['keeper-dock','Move Keeper'], ['density','Fill ordinary population'], ['toast','Achievement notification'], ['react-idle', 'Inactivity guidance'],
            ['cue-take','First Take'], ['cue-give','First Give'], ['cue-bond','Form a friendship'],
            ['cue-hurt','Take from a friend'], 
            ['react-family', 'Support family']]],
        ['Optional ending clues', [
            ['discover-six','Meet Six · paired clue'], ['seven-reminder','Show the Give reminder'], ['create-seven','Give to create Seven'],
            ['family-spawn-0','Meet F · Keeper guidance'], ['qualify-letter','Qualify the next letter']
        ]],
        ['ENDINGS', NL.ENDING_DEFINITIONS.filter(ending => ending.action).map(ending => [ending.action, ending.label])]
    ];

    class DeveloperControls {
        constructor(game) {
            this.game = game;
            this.selectedId = null;
            this.message = 'Developer actions bypass the encounter economy.';
        }

        get world() {
            return this.game.ensureWorld();
        }

        selected(world) {
            return [...world.population, ...world.family.letters].find(
                (d) => d.id === this.selectedId
            );
        }

        spawnStranger(world, template = null) {
            if (world.population.length >= world.c.DEV_MAX_POPULATION) {
                throw new RangeError('Developer population limit reached.');
            }
            const d = new NL.CharacterData(
                `person-${String(world.population.length + 1).padStart(2, '0')}`,
                template,
                world.rng,
                world.c
            );
            NL.initializeIdentity(world, d);
            NL.alignOpportunities(world, d);
            if (!world.recurrence.arrive(d, true, true)) {
                world.usedNames.delete(d.name);
                throw new RangeError(
                    'There is no open place for another visible person yet.'
                );
            }
            world.population.push(d);
            const v = world.views.get(d.id);
            // A test action can interact with its subject immediately.
            if(v.state==='entering'){
                v.x=v.tx;
                v.y=v.ty;
                v.state='present';
            }
            NL.keepInEnvironment(world, v);
            v.pauseLeft = 0;
            world.randomTarget(v);
            this.selectedId = d.id;
            world.revision++;
            return d;
        }

        showSpecial(world, role = null) {
            let data = world.population.find((d) =>
                role ? d.familyRole === role : d.template?.progressiveColour
            );
            if (!data) {
                const template = role
                    ? NL.familyTemplate(
                          role,
                          world.rng,
                          world.c,
                          world.population
                              .filter((d) => d.familyRole)
                              .map((d) => d.initialEncounters)
                      )
                    : {
                          ...NL.AFFECTION_CHARACTER,
                          colour: world.c.AFFECTION_PERSON.COLOUR
                      };
                data = this.spawnStranger(world, template);
            } else {
                if (
                    data.permanentlyGone ||
                    data.lifeStatus !== 'present' ||
                    (NL.isBloodRelative(data) &&
                        data.availability === 'long_distance' &&
                        !data.active)
                )
                    throw new RangeError(
                        'This identity has left. Use an eligible reunion or Restart; this tool does not erase history.'
                    );
                if (!data.active && !world.recurrence.arrive(data, true, true))
                    throw new RangeError('No room for this person yet.');
                this.selectedId = data.id;
            }
            const view = world.views.get(data.id);
            view.state = 'present';
            NL.keepInEnvironment(world, view);
            view.pauseLeft = 0;
            world.randomTarget(view);
            view.visitLeft = Math.max(view.visitLeft, 30);
            NL.updateAppearance(view, world.c);
            world.revision++;
            return data;
        }

        restoreWorld() {
            const g = this.game;
            if (!this.original) return;
            g.dialogue.close();
            g.ui['connection-card'].close();
            g.discoveryQueue=g.discoveryQueue.filter(d=>!d.preview);
            if(g.ui['discovery-toast'].dataset.preview==='true'){g.discoveryTime=0;g.ui['discovery-toast'].hidden=true;}
            g.world = this.original;
            this.original = null;
            g.ending = g.endKind = null;
            g.quote = g.demo = g.meetingScene = null;
            g.guideReturn = g.createReturn = null;
            g.scene = 'world';
            g.input.releaseAll();
            g.informationSignature = g.selectSignature = null;
            this.selectedId = null;
            this.message = 'Returned to your playthrough.';
            g.syncUI();
        }

        numericInput(id) {
            const raw = this.game.ui[id].value;
            const value = Number(raw);
            if (
                raw.trim() === '' ||
                !Number.isInteger(value) ||
                value < 0 ||
                value > this.game.c.DEV_MAX_ENCOUNTERS
            ) {
                throw new RangeError(
                    'Enter a whole number from 0 to ' +
                        this.game.c.DEV_MAX_ENCOUNTERS +
                        '.'
                );
            }
            return value;
        }

        run(action) {
            try {
                const g = this.game;
                if (action === 'restore-world') { this.restoreWorld(); return; }
                if (!g.controlActionsAvailable)
                    throw new RangeError('Finish the active scene first.');
                const input = action === 'held-set' ? this.numericInput('dev-held') :
                    action === 'collection-set' ? this.numericInput('dev-total') : null;
                if (g.keeperStory?.preview) g.keeperStory.exit();
                if (action === 'collection-spawn' && NL.visitorTypes.has(g.ui['collection-type'].value)) {
                    new NL.KeeperStory(g,'interactive','restored');
                    return;
                }
                if (!this.original) {
                    const preview = new NL.World(g.c);
                    this.original = g.world;
                    g.world = preview;
                    g.informationSignature = g.selectSignature = null;
                }
                else if (['restart','discover-six','family-spawn-0'].includes(action)) g.world = new NL.World(g.c);
                const w = g.world;
                w.developmentUsed = true;
                g.updateSpawnAreas();
                if(action==='collection-spawn')g.collection.spawn(this,w,g.ui['collection-type'].value);
                else if (action === 'restart') this.selectedId = null;
                else if(action==='keeper-group'){
                    let added;
                    if(!w.assistance.waveCount){
                        NL.setCollectedForTesting(w,w.c.KEEPER_ARRIVALS.GROUP_AT);
                        w.recurrence.update(0,0);
                        added=w.assistance.waveCount;
                    } else added=w.recurrence.inviteOrdinary(w.c.KEEPER_ARRIVALS.GROUP_SIZE);
                    this.message=added+' ordinary people invited to this test world.';
                    g.syncUI();return;
                }
                else if (action === 'spawn') this.spawnStranger(w);
                else if (action.startsWith('family-person-')) this.showSpecial(w, action.slice(14));
                else if (action === 'family-spawn-0' || action === 'qualify-letter') {
                    if (w.completedEndings.has('family')) throw new RangeError('Choose Meet F to rehearse again.');
                    let d=w.family.letters.at(-1);
                    if (!d || d.activated) d=w.family.spawnNext();
                    if (!d) throw new RangeError('No open place for the next letter.');
                    const v=w.views.get(d.id);
                    Object.assign(w.player,{x:v.x,y:v.y,moveTarget:null});
                    this.selectedId=d.id;
                    NL.familyDiscovery(w,d);
                    if (action==='qualify-letter') {
                        w.player.heldEncounters=Math.max(w.player.heldEncounters,w.c.FAMILY_THRESHOLD-d.encountersLeft);
                        while (!d.activated) {
                            w.cooldowns.give=0;
                            if (!NL.giveEncounter(w,v)) throw new RangeError('Give is unavailable in this scene.');
                        }
                    }
                } else if (['discover-six','seven-reminder','create-seven'].includes(action)) {
                    if (w.completedEndings.has('six-seven')) throw new RangeError('Choose Meet Six to rehearse again.');
                    if (!w.sixSevenProgress.sixId) {
                        const person=[...w.views.values()].find(NL.eligibleOrdinaryPerson);
                        if (!person) throw new RangeError('No eligible person is available in this test world.');
                        person.data.encountersLeft=6;
                        person.pauseLeft=25;
                        person.visitLeft=Math.max(person.visitLeft,30);
                        NL.alignOpportunities(w,person.data);
                        NL.updateSixSevenDiscovery(w,0);
                    }
                    if (action==='discover-six') NL.queueContextHint(w,'six');
                    if (action==='seven-reminder') {
                        if(w.hints.current==='six') w.hints.current=null;
                        w.hints.sevenReminderAt=w.time;
                        NL.updateSixSevenDiscovery(w,0);
                        NL.queueContextHint(w,'seven');
                    }
                    if (action==='create-seven') {
                        const d=this.spawnStranger(w), v=w.views.get(d.id);
                        d.encountersLeft=6;
                        Object.assign(w.player,{x:v.x,y:v.y,moveTarget:null});
                        w.player.heldEncounters=Math.max(1,w.player.heldEncounters);
                        w.cooldowns.give=0;
                        if (!NL.giveEncounter(w,v) || !w.sixSevenProgress.figures)
                            throw new RangeError('The two people must both be available. Choose Meet Six again.');
                    }
                } else if (action === 'collection-set') {
                    w.assistance.granted=0;
                    NL.setCollectedForTesting(w,Math.min(input,w.c.COLLECTION_THRESHOLD));
                    w.universePending=NL.collectionScore(w)===w.c.COLLECTION_THRESHOLD;
                }
                else if (action === 'held-set') {
                    w.player.heldEncounters = input;
                    NL.alignOpportunities(w, w.player, true);
                } else if (action === 'mood-set') {
                    const val = g.ui['mood-select'].value;
                    w.keeperMoodOverride = val === 'auto' ? null : Number(val);
                    w.keeper.until = 0;
                } else if(action==='keeper-dock')w.keeper.dock=((w.keeper.dock||0)+1)%3;
                else if(action==='density'){
                    const present=[...w.views.values()].filter(v=>v.data.kind==='person' && !v.data.briefEncounter).length;
                    w.recurrence.inviteOrdinary(Math.max(0,w.c.RETURN.CAPACITY-present));
                }else if(action==='toast')g.queueDiscovery('six-seven',true);
                else if (action.startsWith('cue-')) {
                    if (w.narrative.current) NL.expireNarrative(w,'rehearsal');
                    const bonded = action==='cue-hurt';
                    let v = bonded && [...w.views.values()].find(v => v.data.meaningfulFriend && v.state === 'present');
                    if (!v) {
                        const d = this.spawnStranger(w);
                        v = w.views.get(d.id);
                        d.encountersLeft = action === 'cue-give' ? 2 : 4;
                    }
                    Object.assign(w.player,{x:v.x,y:v.y+18,moveTarget:null});
                    w.cooldowns.take = w.cooldowns.give = 0;
                    w.keeper.until = 0;
                    w.keeper.pending.length = 0;
                    if (action === 'cue-give' || action === 'cue-bond' || bonded && !v.data.meaningfulFriend) {
                        w.player.heldEncounters = Math.max(1,w.player.heldEncounters);
                        w.keeper.seen.delete('first-give');
                        NL.giveEncounter(w,v);
                    }
                    if (['cue-take','cue-hurt'].includes(action)) {
                        w.keeper.seen.delete('first-take');
                        NL.takeEncounter(w,v);
                    }
                } else if (action.startsWith('react-')) {
                    w.keeperMoodOverride = null;
                    NL.keeperReaction(w,action.slice(6));
                } else if (action === 'power-lock' || action === 'power-restore') w.powerLocked = action === 'power-lock';
                else if (action === 'time-end') {
                    w.completedEndings.delete('time');
                    NL.setCollectedForTesting(w, w.c.COLLECTION_THRESHOLD);
                    w.universePending = true;
                } else if (action === 'family-end') {
                    w.completedEndings.delete('family');
                    w.family.trigger();
                } else if (action === 'six-seven-end') {
                    w.completedEndings.delete('six-seven');
                    const people = [...w.views.values()].filter(v => v.data.kind === 'person' && !NL.isBloodRelative(v.data) && !v.data.briefEncounter);
                    while (people.length < 2) people.push(w.views.get(this.spawnStranger(w).id));
                    NL.prepareSixSevenForTesting(w, people[0], people[1]);
                } else throw new RangeError('Unknown demonstration.');
                w.revision++;
                this.message = `${action.replaceAll('-', ' ')} — applied.`;
                g.checkEndings();
                g.input.clear();
                g.syncUI();
            } catch (error) {
                if (!(error instanceof RangeError)) throw error;
                this.message = error.message;
                this.game.refreshPanels();
            }
        }
    }
    Object.assign(NL, { CONTROL_SECTIONS, DeveloperControls, developmentMode });
})();
