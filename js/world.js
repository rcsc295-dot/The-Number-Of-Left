// WORLD — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    class World {
        constructor(c = NL.CONFIG, rng = Math.random) {
            this.c = c;
            this.rng = rng;
            this.time = 0;
            this.revision = 0;
            this.keeper = { anger: 0, seen: new Set(), recipients: new Set(), idleBeat: 0, idleSeconds: 0, activity: 0, pending: [], losses: 0, replacements: 0,
                line: '', until: 0, nextIndependent: 0, lastEvent: null };
            this.rebellion = {unlocked:false};
            this.assistance = {index:0, granted:0, next:0, amount:0, waveCount:0, replenishAt:0};
            this.universePending = false;
            this.powerLocked = false;
            this.bounds = NL.worldBounds(c);
            this.population = NL.createPopulation(rng, c);
            const initialPeople = this.population
                .filter((d) => !d.template && !d.briefEncounter)
                .slice(0, Math.min(c.INITIAL_VISIBLE, c.NPC_COUNT));
            // Set starting values before the economy creates their opportunity tokens.
            for (const d of initialPeople)
                d.initialEncounters = d.encountersLeft = 1;
            this.views = new Map();
            this.drawList = [];
            this.player = new NL.Player(c);
            this.cycle = { number: 1, phase: 'idle' };
            this.completedEndings = new Set();
            NL.applyCyclePalette(this, 1);
            NL.initializeEconomy(this);
            NL.initializeSocialClock(this);
            NL.initializeSocialIdentities(this);
            NL.initializeSocialGraph(this);
            NL.initializeTelevision(this);
            NL.initializePlaces(this);
            NL.resetSixSevenProgress(this);
            this.meetings = 0;
            this.returns = 0;
            this.endingTriggered = null;
            this.spawningEnabled = true;
            this.sixSeven = null;
            this.spawnAvoidAreas = [];
            this.hints = {
                seen: new Set(),
                queue: [],
                current: null,
                time: 0,
                gap: 0
            };
            this.meterPulse = { direction: null, time: 0 };
            this.cooldowns = { take: 0, give: 0 };
            this.lastActivity = 0;
            this.selected = null;
            this.actionSignal = null;
            this.actionCount = 0;
            this.tutorial = { moved: false, met: false };
            this.recurrence = new NL.RecurrenceSystem(this);
            for (const d of this.population) {
                d.nextReturnAt = NL.isBloodRelative(d)
                    ? c.FIRST_BLOOD_RELATIVE_DELAY / 1000
                    : !d.template ? 0 : Math.max(
                          c.INITIAL_ORDINARY_ONLY_DURATION / 1000,
                          NL.range(rng, [
                              c.RETURN_MIN_DELAY,
                              c.RETURN_MAX_DELAY
                          ])
                      );
            }
            for (const d of initialPeople) {
                this.recurrence.arrive(d, true);
            }
            this.family = new NL.FamilySystem(this);
            
            NL.queueContextHint(this, 'move');
        }

        randomTarget(v) {
            const target = NL.openWorldPosition(
                this,
                this.c.PERSONAL_SPACE,
                v
            ) || {
                x: this.c.WIDTH / 2,
                y: NL.environment(this.c).y + 12
            };
            v.tx = target.x;
            v.ty = target.y;
            v.turnIn = NL.range(this.rng, this.c.WALK_TURN);
        }

        nearest() {
            let best = null;
            let radius = this.c.INTERACTION_RADIUS;
            for (const v of this.views.values()) {
                if (
                    v.state !== 'present' ||
                    v.data.briefEncounter ||
                    v.data.permanentlyGone ||
                    (v.data.encountersLeft <= 0 && !v.data.rebuiltBond)
                ) {
                    continue;
                }
                const d = NL.distance(v, this.player);
                if (d <= radius) {
                    best = v;
                    radius = d;
                }
            }
            return best;
        }

        get goneCount() {
            let n = 0;
            for (const d of this.population) {
                if (d.permanentlyGone) {
                    n++;
                }
            }
            return n;
        }

        update(dt, input, quiet = 0, runEvents = true, onEncounter = null) {
            this.actionSignal = null;
            if (this.endingTriggered) {
                return;
            }
            if (this.sixSevenProgress.pending) {
                NL.updateSixSevenDiscovery(this, dt);
                input.clear();
                return;
            }
            this.time += dt;
            if(this.keeperReleased){
                const elapsed=this.time-this.restoredAt;
                const palettes=this.c.CYCLE_PALETTES;
                const index=Math.floor(elapsed/15)%palettes.length;
                const previous=(index+palettes.length-1)%palettes.length;
                const blend=NL.smooth(Math.min(1,(elapsed%15)/2));
                this.restoredPalette=palettes[index];
                this.environmentWash=elapsed<15 || blend===1 ? this.restoredPalette.wash :
                    'color-mix(in srgb, '+this.restoredPalette.wash+' '+(blend*100)+'%, '+palettes[previous].wash+')';
            }
            NL.updateTelevision(this, dt);
            this.meterPulse.time = Math.max(0, this.meterPulse.time - dt);
            for (const key of ['take', 'give']) {
                this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
            }
            this.player.update(dt, input, false, this);
            this.selected = this.nearest();
            if (this.selected) onEncounter?.(this.selected);
            if (this.selected?.data.kind === 'person') {
                NL.queueContextHint(this, NL.isBloodRelative(this.selected.data) ? 'family' : 'approach');
            }
            NL.updateSixSevenDiscovery(this, 0);
            if (this.sixSevenProgress.pending) {
                input.clear();
                return;
            }
            // Resolve every queued edge against one target. A final action cannot spill to a neighbour.
            for (const action of input.actions) {
                ({ take: NL.takeEncounter, give: NL.giveEncounter })[action](
                    this,
                    this.selected
                );
            }
            if (this.endingTriggered || this.sixSevenProgress.pending) {
                return;
            }
            if (this.selected?.data.kind === 'letter') NL.familyDiscovery(this,this.selected.data);
            this.recurrence.update(dt, quiet);
            this.family.updateSpawns();
            for (const v of this.views.values()) {
                const approaching = v.passing && !v.passing.completed;
                this.updateCharacter(v, dt);
                if(this.visitors){
                    const alreadyMet=v.spentVisit;
                    NL.visitorContact(this,v);
                    if(!alreadyMet && v.spentVisit)onEncounter?.(v);
                }
                if (approaching && v.passing.completed) onEncounter?.(v);
                if (v.walk) NL.updateWalkAnimation(v, dt);
            }
            this.separateCharacters(dt);
            this.family.updateFollowers(dt);
            NL.separateWorld(this);
            NL.updateDepartures(this, dt);
            NL.updateMeetings(this, dt);
            this.family.checkUnlocks();
            this.selected = this.nearest();
            NL.updateSixSevenDiscovery(this, dt);
            NL.checkSixSevenEnding(this);
            if (runEvents && !this.endingTriggered)
                NL.updateSocialClock(this, dt);
            NL.updateKeeperTemper(this, dt);
        }

        // NPC MOVEMENT
        updateCharacter(v, dt) {
            const d = v.data;
            const c = this.c;
            if (v.state === 'farewell') return;
            if (v.createGlow) v.createGlow = Math.max(0, v.createGlow-dt);
            v.feedback = Math.max(0, v.feedback - dt);
            v.moving = false;
            if (v.state === 'final') {
                v.finalElapsed += dt;
                v.opacity =
                    1 -
                    NL.clamp(
                        (v.finalElapsed - c.FINAL_HOLD) / c.FINAL_FADE,
                        0,
                        1
                    );
                if (v.opacity <= 0) {
                    d.active = false;
                    this.views.delete(d.id);
                }
                return;
            }
            if (d.kind === 'letter' && v.state !== 'gathering') {
                if (d.state === 'WANDERING') {
                    NL.updateLetterMovement(this, v, dt);
                }
                return;
            }
            NL.updateAppearance(v, c, dt);
            v.pauseLeft = Math.max(0, v.pauseLeft - dt);
            if (v.hesitation && this.time >= v.hesitation.until) v.hesitation = null;
            const retreat = v.hesitation;
            if (v.state === 'present' && !retreat && NL.updateFollower(this, v, dt)) return;
            if (v.state === 'present') {
                if (!d.briefEncounter) v.visitLeft -= dt;
                if (!retreat && v.visitLeft <= 0 && v.pauseLeft <= 0) {
                    this.recurrence.depart(v);
                }
            }
            if (v.pauseLeft > 0) {
                return;
            }
            v.sitting = false;
            if (v.state === 'present') {
                if (retreat) {
                    v.tx = v.hesitation.x;
                    v.ty = v.hesitation.y;
                } else if (v.passing) {
                    const pass = v.passing,
                        config = c.BRIEF_ENCOUNTERS;
                    if (pass.completed) {
                        pass.elapsed += dt;
                        v.opacity =
                            1 -
                            NL.clamp(
                                (pass.elapsed - config.ZERO_HOLD) /
                                    config.FADE_SECONDS,
                                0,
                                1
                            );
                        if (v.opacity <= 0) {
                            this.recurrence.finishDeparture(v);
                            return;
                        }
                    } else {
                        const lead = Math.min(
                            1.5,
                            NL.distance(v, this.player) / v.speed
                        );
                        const target = NL.keepInEnvironment(this, {
                            x:
                                this.player.x +
                                this.player.vx * lead -
                                Math.sin(pass.heading) *
                                    config.SIDE_OFFSET *
                                    pass.side,
                            y:
                                this.player.y +
                                this.player.vy * lead +
                                Math.cos(pass.heading) *
                                    config.SIDE_OFFSET *
                                    pass.side
                        });
                        const ease = 1 - Math.exp(-dt * 4);
                        v.tx = NL.lerp(v.tx, target.x, ease);
                        v.ty = NL.lerp(v.ty, target.y, ease);
                    }
                } else if (v.socialTarget && this.socialClock.time < v.socialTarget.until) {
                    v.tx = v.socialTarget.x;
                    v.ty = v.socialTarget.y;
                    if (NL.distance(v, v.socialTarget) < 2) return;
                } else if (v.waitingTarget) {
                    v.tx = v.waitingTarget.x;
                    v.ty = v.waitingTarget.y;
                    if (Math.hypot(v.tx - v.x, v.ty - v.y) <= 1) return;
                } else {
                    v.turnIn -= dt;
                    if (
                        v.turnIn <= 0 ||
                        Math.hypot(v.tx - v.x, v.ty - v.y) < 7
                    ) {
                        this.randomTarget(v);
                        if (
                            v.visual.movementStyle === 'rest' &&
                            this.rng() < c.SPECIAL.IDLE_CHANCE
                        ) {
                            v.pauseLeft = NL.range(
                                this.rng,
                                c.SPECIAL.IDLE_SECONDS
                            );
                            v.sitting = true;
                            return;
                        }
                    }
                    applyCharacterBehaviour(this, v);
                    NL.updateStoryMotion(this, v, dt);
                }
            }
            let speed = v.speed;
            if (v.visual.movementStyle === 'slow') {
                speed *= c.SPECIAL.SLOW;
            }
            if (v.visual.movementStyle === 'quick') {
                speed *= c.SPECIAL.QUICK;
            }
            if (
                v.state !== 'leaving' &&
                v.state !== 'gathering' &&
                !v.passing
            ) {
                const target = NL.keepInEnvironment(this, { x: v.tx, y: v.ty });
                v.tx = target.x;
                v.ty = target.y;
            }
            const dx = v.tx - v.x;
            const dy = v.ty - v.y;
            const length = Math.hypot(dx, dy);
            if (length > 1 || v.passing) {
                let heading = Math.atan2(dy, dx);
                if (v.passing) {
                    const pass = v.passing;
                    const turn = Math.atan2(
                        Math.sin(heading - pass.heading),
                        Math.cos(heading - pass.heading)
                    );
                    if (!pass.completed)
                        pass.heading += NL.clamp(
                            turn,
                            -c.BRIEF_ENCOUNTERS.TURN_RATE * dt,
                            c.BRIEF_ENCOUNTERS.TURN_RATE * dt
                        );
                    heading = pass.heading;
                }
                const travel = v.passing
                    ? speed * dt
                    : Math.min(speed * dt, length);
                v.x += Math.cos(heading) * travel;
                v.y += Math.sin(heading) * travel;
                v.step += travel * 0.2;
                v.moving = travel > 0.01;
            }
            if (v.passing) {
                const pass = v.passing,
                    distance = NL.distance(v, this.player);
                if (
                    !pass.completed &&
                    distance <= c.BRIEF_ENCOUNTERS.PASS_RADIUS &&
                    distance > pass.closest + 0.05
                ) {
                    pass.completed = true;
                    d.encountersLeft = 0;
                    d.permanentlyGone = true;
                    d.lifeStatus = 'closed';
                    v.previousNumber = 1;
                    v.feedback = c.FEEDBACK_SECONDS;
                    this.revision++;
                    // One quiet hint in the shared TV queue; a major narrative always keeps priority.
                    NL.keeperReaction(this, 'notice', 'passing-introduction', 'Some people only pass through your life once.');
                }
                pass.closest = distance;
            }
            if (
                v.state === 'entering' &&
                v.x >= this.bounds.left &&
                v.x <= this.bounds.right
            ) {
                v.state = 'present';
                NL.startFamilyWaiting(this, d);
            }
            if (v.state === 'leaving') {
                const remaining = Math.hypot(v.tx - v.x, v.ty - v.y);
                v.opacity = Math.min(1, remaining / 35);
                if (remaining <= 1) this.recurrence.finishDeparture(v);
            }
        }

        separateCharacters(dt) {
            // Soft personal space is visual only. No collision event changes history.
            this.drawList.length = 0;
            for (const v of this.views.values()) {
                if (
                    v.state === 'present' &&
                    v.data.kind === 'person' &&
                    !v.data.briefEncounter
                ) {
                    this.drawList.push(v);
                }
            }
            for (let i = 0; i < this.drawList.length; i++) {
                for (let j = i + 1; j < this.drawList.length; j++) {
                    const a = this.drawList[i];
                    const b = this.drawList[j];
                    const d = NL.distance(a, b);
                    if (d >= this.c.PERSONAL_SPACE) {
                        continue;
                    }
                    const nx = d > 0.01 ? (a.x - b.x) / d : 1;
                    const ny = d > 0.01 ? (a.y - b.y) / d : 0;
                    const push =
                        (this.c.PERSONAL_SPACE - d) * Math.min(dt * 3, 0.5);
                    {
                        a.x = NL.clamp(
                            a.x + nx * push,
                            this.bounds.left,
                            this.bounds.right
                        );
                        a.y = NL.clamp(
                            a.y + ny * push,
                            this.bounds.top,
                            this.bounds.bottom
                        );
                    }
                    {
                        b.x = NL.clamp(
                            b.x - nx * push,
                            this.bounds.left,
                            this.bounds.right
                        );
                        b.y = NL.clamp(
                            b.y - ny * push,
                            this.bounds.top,
                            this.bounds.bottom
                        );
                    }
                }
            }
        }
    }

    function applyCharacterBehaviour(world, v) {
        const style = v.visual.movementStyle;
        const p = world.player;
        const c = world.c;
        if (
            style === 'slow' &&
            NL.distance(p, v) < 75 &&
            v.data.recognitionLevel >= 5
        ) {
            v.tx = v.x;
            v.ty = v.y;
        }
        if (style === 'quick') {
            for (const other of world.views.values()) {
                if (
                    other !== v &&
                    other.state === 'present' &&
                    NL.distance(v, other) < 95 &&
                    NL.distance(v, other) > c.SPECIAL.FOLLOW_GAP
                ) {
                    v.tx = other.x;
                    v.ty = other.y;
                    break;
                }
            }
        }
        // Deliberate avoidance requires a recorded story state; ordinary approach is never an escape signal.
        if (
            v.data.behaviour === 'story-avoid' &&
            NL.distance(p, v) < c.SPECIAL.AVOID_RADIUS
        ) {
            v.tx = NL.clamp(
                v.x + (v.x - p.x),
                world.bounds.left,
                world.bounds.right
            );
            v.ty = NL.clamp(
                v.y + (v.y - p.y),
                world.bounds.top,
                world.bounds.bottom
            );
        }
    }
    Object.assign(NL, { World, applyCharacterBehaviour });
})();
