// RECURRENCE — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    class RecurrenceSystem {
        constructor(world) {
            this.world = world;
            this.nextSpawn = 1/world.c.RETURN.ARRIVALS_PER_SECOND;
            this.candidates = [];
            this.nextBriefAt = world.c.BRIEF_ENCOUNTERS.FIRST_AT;
            this.briefSerial = 0;
            this.nextBloodRelativeAt =
                world.c.FIRST_BLOOD_RELATIVE_DELAY / 1000;
        }

        inviteOrdinary(count) {
            const w=this.world, c=w.c;
            const available=w.population.filter(d=>!d.active && !d.template && !d.briefEncounter &&
                d.lifeStatus==='present' && !d.permanentlyGone && d.encountersLeft>0 && d.encountersLeft!==8);
            let arrived=0;
            for(let i=0;i<count;i++){
                const d=available[i] || (w.population.length<c.DEV_MAX_POPULATION
                    ? new NL.CharacterData('person-'+String(w.population.length+1).padStart(2,'0'),null,w.rng,c) : null);
                if(!d)break;
                if(!available[i]){
                    NL.initializeIdentity(w,d);
                    NL.alignOpportunities(w,d);
                    w.population.push(d);
                }
                if(this.arrive(d,true))arrived++;
            }
            return arrived;
        }

        introductionDue(d) {
            if (d.visits > 0) return true;
            return (
                (!d.template && !NL.isBloodRelative(d)) ||
                this.world.time >=
                    (NL.isBloodRelative(d)
                        ? this.nextBloodRelativeAt
                        : this.world.c.INITIAL_ORDINARY_ONLY_DURATION / 1000)
            );
        }

        eligible(d) {
            return (
                !d.briefEncounter && !NL.visitorTypes.has(d.specialType) &&
                !d.active &&
                this.introductionDue(d) &&
                d.lifeStatus === 'present' &&
                !(
                    NL.isBloodRelative(d) && d.availability === 'long_distance'
                ) &&
                !d.permanentlyGone &&
                d.encountersLeft > 0 &&
                this.world.time >= d.nextReturnAt
            );
        }

        arrive(d, initial = false, developerOverride = false) {
            const w = this.world;
            const c = w.c;
            if (
                !w.spawningEnabled ||
                (NL.visitorTypes.has(d.specialType) && !w.visitors) ||
                (!developerOverride && !this.introductionDue(d)) ||
                d.active ||
                w.views.has(d.id) ||
                (NL.isBloodRelative(d) &&
                    d.availability === 'long_distance' &&
                    !familyReunionEligible(w, d)) ||
                d.lifeStatus !== 'present' ||
                d.permanentlyGone ||
                d.encountersLeft <= 0
            ) {
                return false;
            }
            const interior = initial && !!d.template;
            const position = d.template
                ? NL.getSafeSpawnPosition(w)
                : NL.openWorldPosition(w, c.PERSONAL_SPACE + 4);
            if (!position) return false;
            const e = NL.environment(c);
            const side=this.nextEntranceSide ?? Math.floor(w.rng()*4);
            if(!interior)this.nextEntranceSide=(side+1)%4;
            const angle=(side+(w.rng()-.5)*.8)*Math.PI/2;
            const entry = interior
                ? position
                : {
                      x: e.x + Math.cos(angle) * (e.rx - 20),
                      y: e.y + 12 + Math.sin(angle) * (e.ry - 32)
                  };
            const v = new NL.CharacterView(d, entry.x, entry.y, w.rng, c);
            // Choose once at first arrival. Only newcomers after the opening can carry a later colour.
            if (!w.keeperReleased && !d.template && !d.briefEncounter && d.visitorColour === undefined) {
                const colours = c.CYCLE_PALETTES;
                d.visitorColour = w.time > 0 && w.rng() < c.COLOUR_VISITOR_CHANCE
                    ? colours[1 + Math.floor(w.rng() * (colours.length - 1))].body : null;
            }
            if (!d.template?.svgAsset)
                v.visual.bodyColor = w.restoredPalette?.body || d.visitorColour || w.palette.body;
            v.visitLeft *= d.presenceFactor || 1;
            if (!interior) {
                v.state = 'entering';
            }
            d.active = true;
            if (NL.isBloodRelative(d))
                d.availability = d.familyDistance ? 'long_distance' : 'present';
            if (NL.isBloodRelative(d) && d.visits === 0 && !developerOverride)
                this.nextBloodRelativeAt =
                    w.time + c.BLOOD_RELATIVE_SPAWN_INTERVAL / 1000;
            d.visits++;
            if (d.visits > 1) {
                w.returns++;
            }
            w.views.set(d.id, v);
            if (interior) w.randomTarget(v);
            else {
                v.tx = position.x;
                v.ty = position.y;
            }
            if (NL.isBloodRelative(d)) NL.queueContextHint(w, 'family');
            onStoryArrival(w, v);
            NL.announceArrival(w,v);
            NL.startFamilyWaiting(w, d);
            return true;
        }

        depart(v) {
            v.waitingTarget = null;
            NL.stopFollowing(v.data);
            v.state = 'leaving';
            const e = NL.environment(this.world.c);
            const angle = Math.atan2(
                (v.y - e.y - 12) / (e.ry - 30),
                (v.x - e.x) / (e.rx - 18)
            );
            v.tx = e.x + Math.cos(angle) * (e.rx + 35);
            v.ty = e.y + 12 + Math.sin(angle) * (e.ry + 35);
        }

        finishDeparture(v) {
            const w = this.world;
            const d = v.data;
            d.active = false;
            NL.stopFollowing(d);
            w.views.delete(d.id);
            if (w.selected === v) w.selected = null;
            if (d.briefEncounter) {
                if (v.passing?.completed) NL.queueContextHint(w, 'passing');
                d.permanentlyGone = true;
                d.lifeStatus = 'closed';
                w.usedNames.delete(d.name);
                return;
            }
            if (NL.isBloodRelative(d)) {
                const distant = !!d.familyDistance;
                const delay = NL.range(
                    w.rng,
                    distant
                        ? w.c.FAMILY_AVAILABILITY.LONG_DISTANCE_DELAY
                        : w.c.FAMILY_AVAILABILITY.RETURN_DELAY
                );
                d.availability = distant
                    ? 'long_distance'
                    : 'temporarily_absent';
                d.nextReturnAt = w.time + delay;
                if (distant) d.absenceUntil = w.socialClock.time + delay;
                // Routine absence never spends opportunities, clears history, or ends a family relationship.
                return;
            }
            const multiplier =
                d.template?.movement === 'rest' ? w.c.SPECIAL.LONG_ABSENCE : 1;
            d.nextReturnAt =
                w.time +
                (NL.range(w.rng, [w.c.RETURN_MIN_DELAY, w.c.RETURN_MAX_DELAY]) *
                    multiplier) /
                    Math.sqrt(d.returnWeight) /
                    (d.presenceFactor || 1);
        }

        update(dt, quiet) {
            const w = this.world;
            const c = w.c;
            if (!w.spawningEnabled) {
                return;
            }
            const passing = [...w.views.values()].filter(
                (v) => v.data.briefEncounter
            );
            if (
                w.time >= this.nextBriefAt &&
                passing.length < c.BRIEF_ENCOUNTERS.MAX_ACTIVE
            ) {
                // One bounded slot on the existing active-world clock; missed ticks never build a backlog.
                this.nextBriefAt = w.time + c.BRIEF_ENCOUNTERS.INTERVAL;
                const e = NL.environment(c),
                    p = w.player;
                const prediction = NL.keepInEnvironment(w, {
                    x: p.x + p.vx,
                    y: p.y + p.vy
                });
                let entry = null,
                    best = Infinity;
                const startAngle = w.rng() * Math.PI * 2;
                for (let i = 0; i < 24; i++) {
                    const angle = startAngle + (i * Math.PI) / 12;
                    const point = {
                        x: e.x + Math.cos(angle) * (e.rx - 20),
                        y: e.y + 12 + Math.sin(angle) * (e.ry - 32)
                    };
                    if (
                        NL.distance(point, p) < 100 ||
                        [...w.views.values()].some(
                            (v) => NL.distance(point, v) < 25
                        )
                    )
                        continue;
                    const distance = NL.distance(point, prediction);
                    if (distance < best) {
                        best = distance;
                        entry = point;
                    }
                }
                if (entry) {
                    const d = new NL.CharacterData(
                        'passing-' + ++this.briefSerial,
                        null,
                        w.rng,
                        c
                    );
                    Object.assign(d, {
                        briefEncounter: true,
                        canTake: false,
                        initialEncounters: 1,
                        encountersLeft: 1,
                        active: true,
                        visits: 1,
                        opportunities: []
                    });
                    NL.initializeIdentity(w, d);
                    const v = new NL.CharacterView(
                        d,
                        entry.x,
                        entry.y,
                        w.rng,
                        c
                    );
                    v.visual.bodyColor = (w.restoredPalette || w.palette).body;
                    const heading = Math.atan2(
                        prediction.y - entry.y,
                        prediction.x - entry.x
                    );
                    const inward =
                        Math.cos(heading) * (e.y + 12 - p.y) -
                        Math.sin(heading) * (e.x - p.x);
                    v.passing = {
                        heading,
                        side: inward >= 0 ? 1 : -1,
                        elapsed: 0,
                        closest: Infinity,
                        completed: false
                    };
                    v.speed = c.BRIEF_ENCOUNTERS.SPEED;
                    v.tx = prediction.x;
                    v.ty = prediction.y;
                    w.views.set(d.id, v);
                }
            }
            const rules=c.KEEPER_ARRIVALS, a=w.assistance, score=NL.collectionScore(w);
            const helping=!w.rebellion.unlocked && !w.keeperReleased && !w.completedEndings.has('time') &&
                !w.endingTriggered && score>=rules.FASTER_AT && score<c.COLLECTION_THRESHOLD;
            const capacity=helping && score>=rules.GROUP_AT ? rules.MAX_PRESENT : c.RETURN.CAPACITY;
            const people = [...w.views.values()].filter(
                (v) => v.data.kind === 'person' && !v.data.briefEncounter
            );
            if(helping && w.time>=a.replenishAt){
                const room=capacity-people.length;
                const due=score>=rules.GROUP_AT && a.waveCount<rules.GROUP_SIZE;
                const targets=people.filter(v=>!v.data.template && v.state==='present' && v.data.encountersLeft>0 && v.data.encountersLeft!==8);
                const count=due ? rules.GROUP_SIZE-a.waveCount : score>=rules.REFILL_AT && targets.length<rules.MIN_TARGETS ? 1 : 0;
                if(count && room>0){
                    const added=this.inviteOrdinary(Math.min(room,count));
                    a.replenishAt=w.time+rules.REFILL_INTERVAL;
                    if(added){
                        if(due && !a.waveCount)NL.keeperReaction(w,'assistance',null,"I've brought you more people.");
                        if(due)a.waveCount+=added;
                        return;
                    }
                }
            }
            const newcomer = w.population.find(
                (d) =>
                    NL.isBloodRelative(d) &&
                    d.visits === 0 &&
                    !d.active &&
                    d.lifeStatus === 'present' &&
                    !d.permanentlyGone &&
                    d.encountersLeft > 0
            );
            const visitorDue = w.visitors && w.time >= w.visitors.next;
            const ordinaryCapacity = capacity - Number(!!w.visitors);
            const exitLead =
                (c.WIDTH / 2 + c.RETURN.MARGIN) / c.RETURN.EDGE_SPEED + 1;
            const reserve =
                newcomer && w.time >= this.nextBloodRelativeAt - exitLead;
            // A full park makes room through the same routine departure used for family introductions.
            if (
                ((reserve && people.length >= ordinaryCapacity) ||
                    (visitorDue && people.length >= capacity)) &&
                !people.some((v) => v.state === 'leaving')
            ) {
                const visitor = people
                    .filter(
                        (v) =>
                            v.state === 'present' &&
                            !v.data.template &&
                            !NL.visitorTypes.has(v.data.specialType) &&
                            !v.data.briefEncounter &&
                            v.data.follow.remaining <= 0 &&
                            v.pauseLeft <= 0
                    )
                    .sort((a, b) => a.visitLeft - b.visitLeft)[0];
                if (visitor) this.depart(visitor);
            }
            this.nextSpawn -= helping ? dt/rules.INTERVAL_FACTOR : dt;
            const arrivalDue = this.nextSpawn <= 0;
            if (arrivalDue) {
                this.nextSpawn = 1/c.RETURN.ARRIVALS_PER_SECOND;
                if (visitorDue && people.length < capacity && NL.inviteVisitor(w)) return;
            }
            if (
                newcomer &&
                this.eligible(newcomer) &&
                people.length < ordinaryCapacity
            ) {
                if (this.arrive(newcomer)) return;
            }
            if (!arrivalDue || people.length >= ordinaryCapacity - Number(!!reserve)) return;
            this.candidates.length = 0;
            let total = 0;
            for (const d of w.population) {
                if (this.eligible(d)) {
                    this.candidates.push(d);
                    total += d.returnWeight;
                }
            }
            // Give due local relatives the next free slot; random weighting cannot strand them off-screen.
            const family = this.candidates
                .filter((d) => NL.isBloodRelative(d))
                .sort((a, b) => a.nextReturnAt - b.nextReturnAt)[0];
            if (family) {
                this.arrive(family);
                return;
            }
            let ticket = w.rng() * total;
            for (const d of this.candidates) {
                ticket -= d.returnWeight;
                if (ticket <= 0) {
                    this.arrive(d,true);
                    break;
                }
            }
        }
    }

    function familyReunionEligible(world, data) {
        return (
            NL.isBloodRelative(data) &&
            data.availability === 'long_distance' &&
            !!data.familyDistance &&
            data.lifeStatus === 'present' &&
            !data.active &&
            !data.permanentlyGone &&
            data.encountersLeft > 0 &&
            !world.views.has(data.id) &&
            world.socialClock.time >= data.absenceUntil
        );
    }

    function familyAvailabilityLabel(data) {
        if (!NL.isBloodRelative(data)) return '';
        if (data.availability === 'long_distance')
            return data.active
                ? 'Long distance · visiting'
                : 'Long distance · reunion possible';
        return data.active ? 'Here' : 'Temporarily absent · can return';
    }

    function onStoryArrival(world, v) {
        const d = v.data;
        const visits = world.c.STORY.VISITS;
        if (!d.template) {
            return;
        }
        d.storyState =
            d.visits < visits[1]
                ? 'alone'
                : d.visits < visits[2]
                  ? 'alongside'
                  : d.visits < visits[3]
                    ? 'waiting'
                    : 'returning-alone';
        v.storyHold = world.c.STORY.HOLD_SECONDS;
        v.storyAnchor = d.template.key === 'blue';
    }

    function updateStoryMotion(world, v, dt) {
        if (!v.storyAnchor || v.storyHold <= 0) {
            return;
        }
        const c = world.c.STORY;
        const d = v.data;
        v.tx = c.ANCHOR_X;
        v.ty = c.ANCHOR_Y;
        if (Math.hypot(v.x - v.tx, v.y - v.ty) < 12) {
            v.storyHold -= dt;
            if (d.storyState === 'waiting') {
                v.sitting = true;
            }
        }
        if (d.storyState === 'alongside') {
            const companion = world.views.get(d.companionId);
            if (companion && companion.state === 'present') {
                companion.tx = c.ANCHOR_X + 30;
                companion.ty = c.ANCHOR_Y;
                companion.turnIn = 2;
            }
        }
        // If the companion is away or permanently absent, the place stays empty.
        // No resurrection or mandatory pair spawn to make a story beat happen.
    }
    Object.assign(NL, {
        familyReunionEligible,
        familyAvailabilityLabel,
        RecurrenceSystem,
        onStoryArrival,
        updateStoryMotion
    });
})();
