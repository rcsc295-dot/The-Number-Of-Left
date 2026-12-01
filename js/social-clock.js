// SOCIAL CLOCK — independent active-time checks, one current narrative, no interval timers.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function initializeSocialClock(world) {
        world.socialClock = {
            time: 0,
            enhanced: false,
            nextAutonomous: world.c.AUTONOMY.FIRST_AT,
            meeting: null,
            autonomousHistory: [],
            nextEvent: world.c.SOCIAL.EVENT_INTERVAL,
            nextReunion: world.c.SOCIAL.REUNION_INTERVAL,
            nextAllowedAt: 0,
            lastType: null,
            lastCharacter: null,
            lastCharacterAt: -Infinity,
            firstFriend: null,
            firstConsequenceAt: null,
            evaluations: 0,
            reunionChecks: 0
        };
        world.narrative = { current: null, queue: [], history: [] };
        world.informationNotice = '';
    }
    function weightedType(world, types) {
        const priority = {
            CONNECTION: ['growth', 'romance'], CONSEQUENCE: ['conflict', 'life-move'],
            DISTANCE: ['move', 'life-move', 'drift'], RECOGNITION: ['growth'], ACCEPTANCE: ['drift', 'move']
        }[world.palette.theme] || [];
        const weights = types.map((type) => priority.includes(type) ? 3 : type === 'conflict' ? 0.5 : 1);
        let ticket = world.rng() * weights.reduce((sum, n) => sum + n, 0);
        for (let index = 0; index < types.length; index++) {
            ticket -= weights[index];
            if (ticket <= 0) return types[index];
        }
        return types.at(-1);
    }
    function updateSocialClock(world, dt) {
        const clock = world.socialClock;
        if (world.endingTriggered) return;
        clock.time += dt;
        const enhanced = world.time - world.lastActivity >= world.c.AUTONOMY.INACTIVITY;
        if (enhanced && !clock.enhanced) clock.nextAutonomous = Math.min(clock.nextAutonomous, clock.time);
        clock.enhanced = enhanced;
        const meeting = clock.meeting;
        if (meeting) {
            const people = meeting.ids.map((id) => world.views.get(id));
            const valid = people.every((v) => v?.state === 'present' && v.socialTarget);
            if (valid && people.every((v) => NL.distance(v, v.socialTarget) < 5)) {
                const data = people.map((v) => v.data);
                for (let i = 1; i < data.length; i++)
                    NL.changeTie(world, data[0], data[i], meeting.kind === 'separation' ? -35 : 12,
                        meeting.kind === 'separation' ? 25 : -8);
                for (const v of people) {
                    v.socialTarget = null;
                    v.pauseLeft = 2;
                    world.randomTarget(v);
                }
                if (meeting.kind === 'separation') {
                    const friend = data.find((d) => d.meaningfulFriend && d.strength < 25);
                    if (friend) NL.breakFriendship(world, friend, 'independent-conflict');
                }
                clock.autonomousHistory.push({ at: clock.time, cycle: world.cycle.number,
                    kind: meeting.kind, ids: meeting.ids, actor: 'npc', completed: true });
                clock.autonomousHistory = clock.autonomousHistory.slice(-80);
                NL.keeperReaction(world, 'notice', 'autonomous-' + clock.time, meeting.kind === 'separation' ? 'A disagreement changes the shape of a small circle.' :
                    meeting.kind === 'group' ? 'A small circle forms without asking you to join.' :
                    'Two people find a little time for one another.');
                clock.meeting = null;
            } else if (!valid || clock.time >= meeting.until) {
                for (const v of people) if (v) v.socialTarget = null;
                clock.meeting = null;
            }
        }
        if (!clock.meeting && clock.time >= clock.nextAutonomous && !world.sixSevenProgress.pending) {
            startAutonomousEvent(world);
            clock.nextAutonomous = clock.time + (clock.enhanced ? world.c.AUTONOMY.OBSERVING_GAP : world.c.AUTONOMY.ORDINARY_GAP);
        }
        if (
            world.sixSevenProgress.pending ||
            NL.narrativeBlocking(world) ||
            world.narrative.queue.length
        )
            return;
        if (clock.time < clock.nextAllowedAt) return;
        // Give the first friendship a little breathing room, then a real existing choice.
        if (world.keeperReleased && clock.firstConsequenceAt !== null) {
            if (clock.time < clock.firstConsequenceAt) return;
            const friend = world.population.find(
                (d) => d.id === clock.firstFriend
            );
            if (!friend.meaningfulFriend || friend.permanentlyGone || friend.lifeStatus === 'closed')
                clock.firstConsequenceAt = null;
            else if (NL.startFriendshipEvent(world, 'growth', friend.id)) {
                clock.nextEvent = clock.time + world.c.SOCIAL.EVENT_INTERVAL;
                return;
            }
        }
        if (clock.time >= clock.nextReunion) {
            clock.nextReunion = clock.time + world.c.SOCIAL.REUNION_INTERVAL;
            clock.reunionChecks++;
            const eligible = world.population.filter(
                (d) =>
                    (NL.isBloodRelative(d)
                        ? NL.familyReunionEligible(world, d)
                        : d.lifeStatus === 'departed') &&
                    !d.permanentlyGone &&
                    clock.time >= d.absenceUntil &&
                    (d.id !== clock.lastCharacter ||
                        clock.time - clock.lastCharacterAt >=
                            world.c.SOCIAL.MIN_ABSENCE)
            );
            if (
                eligible.length &&
                world.rng() < (world.palette.theme === 'RECOGNITION' ? 0.85 : world.c.SOCIAL.REUNION_CHANCE)
            ) {
                const friend = NL.pick(world, eligible);
                if (NL.returnFriend(world, friend)) {
                    clock.lastCharacter = friend.id;
                    clock.lastCharacterAt = clock.time;
                    return;
                }
            }
        }
        if (clock.time >= clock.nextEvent) {
            clock.nextEvent = clock.time + world.c.SOCIAL.EVENT_INTERVAL;
            clock.evaluations++;
            const types = NL.eligibleEventTypes(world).filter(
                (type) => type !== clock.lastType
            );
            if (types.length && world.rng() < world.c.SOCIAL.EVENT_CHANCE)
                NL.startFriendshipEvent(world, weightedType(world, types));
        }
    }
    function startAutonomousEvent(world, requested = null) {
        const clock = world.socialClock;
        if (world.endingTriggered || world.cycle.phase !== 'idle' || clock.meeting) return false;
        let kind = requested || NL.pick(world, ['meeting', 'meeting', 'group', 'separation', 'departure', 'reunion']);
        if (kind === 'reunion') {
            const returning = world.population.find((d) => !d.active && !d.permanentlyGone &&
                !NL.isBloodRelative(d) && d.visits > 0 && d.encountersLeft > 0 &&
                (d.lifeStatus === 'present' || (d.lifeStatus === 'departed' && clock.time >= d.absenceUntil)));
            if (returning && !NL.narrativeBlocking(world)) {
                const arrived = returning.lifeStatus === 'departed' ? NL.returnFriend(world, returning) :
                    world.recurrence.arrive(returning, false);
                if (arrived) {
                    NL.recordInteraction(world, returning, 'autonomous-return', { actor: 'npc' });
                    NL.keeperReaction(world, 'notice', 'familiar-' + clock.time, 'Someone who was away finds a way back.');
                    clock.autonomousHistory.push({ at: clock.time, cycle: world.cycle.number, kind, actor: 'npc', completed: true });
                    return true;
                }
            }
            kind = 'meeting';
        }
        const people = [...world.views.values()].filter((v) =>
            v.state === 'present' && v.data.kind === 'person' && !v.data.briefEncounter &&
            !NL.isBloodRelative(v.data) && v.data.follow.remaining <= 0 && !v.data.permanentlyGone &&
            !world.narrative.current?.ids?.includes(v.data.id));
        if (kind === 'departure' && people.length > 3) {
            const view = NL.pick(world, people), data = view.data;
            if (NL.leaveFriend(world, data, 'move', null, 0, false, 'quiet', true)) {
                // Relocation changes availability; it never transfers player-specific opportunities.
                if (data.encountersLeft > 2) {
                    data.encountersLeft = Math.max(2, data.encountersLeft - 1);
                    if (data.encountersLeft === 7) data.encountersLeft = 6;
                }
                NL.recordInteraction(world, data, 'autonomous-departure', { actor: 'npc', reason: 'move' });
                clock.autonomousHistory.push({ at: clock.time, cycle: world.cycle.number, kind, ids: [data.id], actor: 'npc', completed: true });
                NL.keeperReaction(world, 'notice', 'independent-' + clock.time, 'Someone decides to move away. Some choices were never yours to make.');
                world.revision++;
                return true;
            }
        }
        if (people.length < 2) return false;
        const first = NL.pick(world, people);
        people.sort((a, b) => NL.distance(a, first) - NL.distance(b, first));
        const group = people.slice(0, kind === 'group' ? 3 : 2);
        const point = NL.keepInEnvironment(world, {
            x: group.reduce((sum, v) => sum + v.x, 0) / group.length,
            y: group.reduce((sum, v) => sum + v.y, 0) / group.length
        });
        const until = clock.time + 20;
        group.forEach((v, i) => {
            const angle = i * Math.PI * 2 / group.length;
            v.socialTarget = { ...NL.keepInEnvironment(world, {
                x: point.x + Math.cos(angle) * 24, y: point.y + Math.sin(angle) * 24
            }), until };
            v.pauseLeft = 0;
            v.visitLeft = Math.max(v.visitLeft, 24);
        });
        clock.meeting = { ids: group.map((v) => v.data.id), kind, until };
        return true;
    }
    Object.assign(NL, { initializeSocialClock, updateSocialClock, startAutonomousEvent });
})();
