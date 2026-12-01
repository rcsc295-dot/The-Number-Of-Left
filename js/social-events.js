// SOCIAL EVENTS — eligibility, visible warnings, choices, departures and reunions.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function friendsInWorld(world) {
        return world.population.filter(
            (d) =>
                d.relationship === 'FRIEND' &&
                d.lifeStatus === 'present' &&
                !d.permanentlyGone &&
                d.active &&
                world.views.get(d.id)?.state === 'present'
        );
    }
    function leaveFriend(
        world,
        data,
        reason,
        choice,
        delay = 0,
        irreversible = false,
        farewell = 'unfinished',
        silent = false
    ) {
        if (
            world.endingTriggered ||
            world.sixSevenProgress.pending ||
            data.lifeStatus !== 'present' ||
            data.permanentlyGone
        )
            return false;
        if (NL.isBloodRelative(data))
            return leaveFamilyForDistance(
                world,
                data,
                reason,
                choice,
                delay,
                farewell,
                silent
            );
        if (data.meaningfulFriend) {
            world.keeper.losses++;
            NL.keeperReaction(world, 'loss');
        }
        if (['conflict', 'circle_split'].includes(reason)) NL.breakFriendship(world, data, reason);
        NL.alignOpportunities(world, data);
        const departure = {
            reason,
            choice,
            lost: data.encountersLeft,
            at: world.socialClock.time,
            farewell,
            irreversible
        };
        data.departures.push(departure);
        data.lifeStatus = irreversible ? 'closed' : 'departed';
        data.active = false;
        NL.stopFollowing(data);
        data.location = 'away';
        data.relationshipState = 'absent';
        data.absenceUntil = world.socialClock.time + world.c.SOCIAL.MIN_ABSENCE;
        data.opportunities = []; // Lost opportunities are not credited or transferred to the player.
        NL.recordInteraction(world, data, 'departure', departure);
        const view = world.views.get(data.id);
        if (view) {
            view.state = 'farewell';
            view.moving = false;
            view.farewellTime = -delay;
            view.pauseLeft = Infinity;
        }
        if (world.selected?.data.id === data.id) world.selected = null;
        NL.updateSixSevenDiscovery(world, 0);
        world.revision++;
        if (!silent)
            NL.showNarrative(
                world,
                data.name + ' has left',
                NL.departureStory(world, data, departure)
            );
        return true;
    }
    function leaveFamilyForDistance(
        world,
        data,
        reason,
        choice,
        delay,
        farewell,
        silent
    ) {
        // Only a named major life event can change family accessibility. Conflict/quiet drift cannot do so.
        if (
            !['move', 'relocation', 'study_abroad', 'work_abroad'].includes(
                reason
            ) ||
            typeof choice !== 'string' ||
            !choice.trim() ||
            world.endingTriggered ||
            world.sixSevenProgress.pending ||
            (!data.active && data.familyDistance)
        )
            return false;
        const departure = {
            reason,
            choice,
            lost: 0,
            retained: data.encountersLeft,
            at: world.socialClock.time,
            farewell,
            irreversible: false,
            familyDistance: true
        };
        data.departures.push(departure);
        data.familyDistance = departure;
        data.availability = 'long_distance';
        data.active = false;
        data.location = 'another place';
        data.absenceUntil =
            world.socialClock.time +
            NL.range(
                world.rng,
                world.c.FAMILY_AVAILABILITY.LONG_DISTANCE_DELAY
            );
        NL.stopFollowing(data);
        NL.recordInteraction(world, data, 'family-relocation', departure);
        NL.recordInteraction(world, data, 'departure', departure);
        const view = world.views.get(data.id);
        if (view)
            Object.assign(view, {
                state: 'farewell',
                waitingTarget: null,
                moving: false,
                farewellTime: -delay,
                pauseLeft: Infinity
            });
        if (world.selected?.data.id === data.id) world.selected = null;
        NL.updateSixSevenDiscovery(world, 0);
        world.revision++;
        if (!silent)
            NL.showNarrative(
                world,
                data.name + ' will be farther away',
                NL.departureStory(world, data, departure)
            );
        return true;
    }

    function updateDepartures(world, dt, includeFinal = false) {
        for (const view of world.views.values()) {
            if (includeFinal && view.state === 'final') {
                view.finalElapsed += dt;
                view.opacity =
                    1 -
                    NL.clamp(
                        (view.finalElapsed - world.c.FINAL_HOLD) /
                            world.c.FINAL_FADE,
                        0,
                        1
                    );
                if (view.opacity <= 0) {
                    view.data.active = false;
                    world.views.delete(view.data.id);
                }
            }
            if (view.state === 'farewell') {
                view.farewellTime += dt;
                view.opacity =
                    1 -
                    NL.smooth(
                        view.farewellTime / world.c.SOCIAL.FAREWELL_SECONDS
                    );
                if (view.opacity <= 0) world.views.delete(view.data.id);
            }
        }
    }
    function returnFriend(world, data) {
        if (NL.isBloodRelative(data)) {
            if (
                world.endingTriggered ||
                world.sixSevenProgress.pending ||
                NL.narrativeBlocking(world) ||
                !NL.familyReunionEligible(world, data)
            )
                return false;
            const capacity = world.c.RETURN.CAPACITY;
            if (
                [...world.views.values()].filter(
                    (v) => v.data.kind === 'person'
                ).length >= capacity
            )
                return false;
            if (!world.recurrence.arrive(data, true)) return false;
            const view = world.views.get(data.id);
            view.pauseLeft = 5;
            NL.stopFollowing(data);
            data.reunions++;
            NL.recordInteraction(world, data, 'reunion', {
                reason: data.familyDistance.reason,
                state: 'long_distance',
                retained: data.encountersLeft
            });
            NL.showNarrative(
                world,
                data.name + ' is visiting',
                NL.reunionStory(world, data, data.familyDistance)
            );
            world.revision++;
            return true;
        }
        if (
            world.endingTriggered ||
            data.lifeStatus !== 'departed' ||
            data.permanentlyGone ||
            world.socialClock.time < data.absenceUntil ||
            world.views.get(data.id)?.state === 'farewell'
        )
            return false;
        const departure = data.departures.at(-1);
        if (!departure) return false;
        const position = NL.openWorldPosition(
            world,
            world.c.PERSONAL_SPACE + 4
        );
        if (!position) return false;
        const warm =
            (data.traits.includes('Loyal') || data.strength >= 50) &&
            !['conflict', 'circle_split'].includes(departure.reason);
        data.lifeStatus = 'present';
        data.location = world.places.city;
        NL.stopFollowing(data);
        data.relationshipState = warm ? 'warm' : 'hesitant';
        data.encountersLeft = warm ? 3 : 2;
        data.opportunities = [];
        NL.alignOpportunities(world, data);
        data.nextReturnAt = world.time;
        data.presenceFactor = warm ? 1 : 0.75;
        data.active = false;
        if (!world.recurrence.arrive(data, true)) {
            data.lifeStatus = 'departed';
            return false;
        }
        const view = world.views.get(data.id);
        Object.assign(view, position, {
            tx: position.x,
            ty: position.y,
            pauseLeft: 5
        });
        data.reunions++;
        NL.changeStrength(data, warm ? 6 : -4);
        NL.recordInteraction(world, data, 'reunion', {
            reason: departure.reason,
            state: data.relationshipState
        });
        NL.showNarrative(
            world,
            data.name + ' returns',
            NL.reunionStory(world, data, departure)
        );
        world.revision++;
        return true;
    }
    function eligibleEventTypes(world, friends = friendsInWorld(world)) {
        if (!world.keeperReleased) return [];
        const types = world.places.active && world.population.some(NL.isBloodRelative) ? ['life-move'] : [];
        const ordinary = friends.filter((d) => !NL.isBloodRelative(d));
        if (ordinary.length) types.push('romance');
        if (friends.length) types.push('move');
        if (ordinary.length) types.push('drift', 'growth');
        if (
            ordinary.some((a) =>
                ordinary.some((b) => a !== b && a.connections.includes(b.id))
            )
        )
            types.push('conflict');
        return types;
    }
    function startFriendshipEvent(world, type, friendId = null) {
        if (!world.keeperReleased) return false;
        if (
            world.endingTriggered ||
            world.sixSevenProgress.pending ||
            NL.narrativeBlocking(world) ||
            world.narrative.queue.length
        )
            return false;
        if (type === 'life-move') {
            if (!world.places.active) return false;
            world.narrative.current = {
                kind: 'decision', type, title: 'Another horizon',
                text: 'A new life awaits you far from home.', ids: [], elapsed: 0,
                choices: [{ id: 'go', label: 'GO' }, { id: 'stay', label: 'STAY' }]
            };
            world.socialClock.lastType = type;
            return true;
        }
        const friends = friendsInWorld(world).filter(
            (d) => type === 'move' || !NL.isBloodRelative(d)
        );
        const candidates = friends.filter((data) =>
            friendId
                ? data.id === friendId
                : data.id !== world.socialClock.lastCharacter ||
                  world.socialClock.time - world.socialClock.lastCharacterAt >=
                      world.c.SOCIAL.EVENT_INTERVAL * 2
        );
        // Recent, personally established friendships get the early emotional stakes.
        candidates.sort(
            (a, b) =>
                Number(NL.isBloodRelative(a)) - Number(NL.isBloodRelative(b)) ||
                (b.friendSince ?? -1) - (a.friendSince ?? -1)
        );
        const a =
            type === 'conflict'
                ? candidates.find((data) =>
                      friends.some(
                          (other) =>
                              other !== data &&
                              data.connections.includes(other.id)
                      )
                  )
                : candidates[0];
        if (!a || !eligibleEventTypes(world, friends).includes(type))
            return false;
        const b =
            type === 'conflict'
                ? friends.find((d) => d !== a && a.connections.includes(d.id))
                : null;
        if (type === 'conflict' && !b) return false;
        const circle =
            type === 'conflict'
                ? NL.connectedGroup(world, a).filter(
                      (d) =>
                          d.lifeStatus === 'present' &&
                          !NL.isBloodRelative(d) &&
                          d.active &&
                          (d.relationship === 'FRIEND' ||
                              d.follow.remaining > 0)
                  )
                : [];
        const vulnerable =
            type === 'conflict' &&
            circle.length >= 3 &&
            circle.every((d) => d.strength < 55) &&
            circle.some(
                (d) =>
                    d.traits.includes('Sensitive') ||
                    d.traits.includes('Impulsive')
            );
        const messages = {
            romance: { title: 'A different closeness', text: `${a.name} needs room for a new relationship. Can you give them space?`,
                choices: [['space', 'YES', 'make room for their new relationship'], ['time', 'NO', 'ask for time together']] },
            move: { title: 'Another place', text: `${a.name} is moving away. Would you encourage them to go?`,
                choices: [['goodbye', 'GO', 'spend a last afternoon together'], ['stay', 'STAY', 'ask them to stay']] },
            drift: { title: 'A little distance', text: `${a.name} has grown quieter. Will you reach out?`,
                choices: [['reach', 'YES', 'reach out despite the distance'], ['space', 'NO', 'give them space']] },
            growth: { title: 'Room for someone else', text: `${a.name} would like you to meet someone new.`,
                choices: [['welcome', 'YES', 'welcome a new connection'], ['keep', 'NO', 'keep the friendship between the two of you']] },
            conflict: { title: 'Between friends', text: `${a.name} asks you to take their side against ${b?.name}.`,
                choices: [['a', 'YES', `support ${a.name}`], ['b', 'NO', `support ${b?.name}`]] }
        };
        const spec = messages[type];
        if (!spec) return false;
        world.narrative.current = {
            kind: 'decision',
            title: spec.title,
            text: spec.text,
            choices: spec.choices.map(([id, label, storyAction]) => ({
                id,
                label,
                storyAction
            })),
            type,
            ids: [a.id, b?.id].filter(Boolean),
            circle: circle.map((d) => d.id),
            vulnerable,
            elapsed: 0
        };
        NL.queueContextHint(world, 'choice');
        if (a.id === world.socialClock.firstFriend)
            world.socialClock.firstConsequenceAt = null;
        world.player.moveTarget = null;
        world.player.vx = 0;
        world.player.vy = 0;
        NL.recordInteraction(world, a, 'event', { event: type });
        if (b) NL.recordInteraction(world, b, 'event', { event: type });
        if (vulnerable)
            for (const data of circle)
                NL.recordInteraction(world, data, 'warning', {
                    event: 'circle_split'
                });
        world.socialClock.lastType = type;
        world.socialClock.lastCharacter = a.id;
        world.socialClock.lastCharacterAt = world.socialClock.time;
        return true;
    }
    function resolveFriendshipChoice(world, choiceId) {
        const event = world.narrative.current;
        if (event?.kind !== 'decision' || world.endingTriggered) return false;
        const choice = event.choices.find((c) => c.id === choiceId);
        if (!choice) return false;
        if (event.type === 'life-move') {
            world.narrative.current = null;
            world.lastActivity = world.time;
            world.narrative.history.push({ type: event.type, choice: choiceId, actor: 'player', at: world.socialClock.time });
            if (choiceId === 'go') {
                for (const data of world.population.filter(NL.isBloodRelative))
                    NL.reduceFamilyEncounters(world, data, 'move abroad');
                world.places.city++;
                NL.introducePerson(world, null);
            } else {
                for (const data of world.population.filter((d) => d.meaningfulFriend)) NL.changeStrength(data, 3);
            }
            NL.showNarrative(world, 'What changes', choiceId === 'go' ?
                'New faces become possible; time with family becomes rarer.' :
                'You keep familiar company; this opportunity passes elsewhere.').type = event.type;
            world.socialClock.nextAllowedAt = world.socialClock.time + world.c.SOCIAL.EVENT_GAP;
            world.revision++;
            return true;
        }
        const a = world.population.find((d) => d.id === event.ids[0]),
            b = world.population.find((d) => d.id === event.ids[1]);
        if (!a || a.lifeStatus !== 'present') {
            world.narrative.current = null;
            return false;
        }
        world.lastActivity = world.time;
        const originalStrength = a.strength;
        world.narrative.current = null; // Clear first: a second click cannot execute this decision again.
        for (const data of [a, b].filter(Boolean))
            NL.recordInteraction(world, data, 'choice', {
                event: event.type,
                choice: choice.id,
                storyAction: choice.storyAction
            });
        let text = '';
        if (event.type === 'romance') {
            a.presenceFactor = 0.65;
            if (choiceId === 'space') {
                NL.changeStrength(a, a.traits.includes('Independent') ? 10 : 5);
                a.relationshipState = 'distant';
                text = `${a.name} appreciates the room to choose. They will be less present, but the friendship is still here.`;
            } else {
                NL.changeStrength(a, a.traits.includes('Loyal') ? 8 : -8);
                a.relationshipState = a.strength >= 35 ? 'warm' : 'distant';
                if (a.strength < 25)
                    leaveFriend(
                        world,
                        a,
                        'romance',
                        choice.storyAction,
                        0,
                        false,
                        'unfinished'
                    );
                else
                    text = `${a.name} agrees that your time together matters. Finding that time may still be difficult.`;
            }
        } else if (event.type === 'move') {
            if (
                choiceId === 'stay' &&
                !a.traits.includes('Independent') &&
                a.strength >= 60
            ) {
                if (!NL.isBloodRelative(a)) NL.changeStrength(a, -5);
                text = `${a.name} postpones the move. They stay for now, without promising that this will always be enough.`;
            } else {
                if (!NL.isBloodRelative(a))
                    NL.changeStrength(a, choiceId === 'goodbye' ? 8 : -10);
                leaveFriend(
                    world,
                    a,
                    'move',
                    choice.storyAction,
                    0,
                    false,
                    choiceId === 'goodbye' ? 'afternoon' : 'unfinished'
                );
            }
        } else if (event.type === 'drift') {
            const change =
                choiceId === 'reach'
                    ? a.traits.includes('Independent')
                        ? -5
                        : 10
                    : a.traits.includes('Reserved')
                      ? 5
                      : -8;
            NL.changeStrength(a, change);
            if (a.strength < 25)
                leaveFriend(
                    world,
                    a,
                    'drift',
                    choice.storyAction,
                    0,
                    false,
                    'quiet'
                );
            else {
                a.relationshipState = change > 0 ? 'warm' : 'distant';
                text =
                    change > 0
                        ? `${a.name} responds in their own way. The friendship has room to recover.`
                        : `${a.name} keeps some distance. The decision has not ended the friendship, but it has changed its shape.`;
            }
        } else if (event.type === 'growth') {
            if (choiceId === 'welcome') {
                const data = NL.introducePerson(world, a);
                if (data) {
                    NL.keeperReaction(world, 'independent', 'new-circle');
                    NL.changeStrength(a, 8);
                    text = `${a.name} introduces ${data.name}. A connection from their life has become part of yours; becoming friends still takes care.`;
                } else
                    text =
                        'There is no room for an arrival right now. The introduction can wait.';
            } else {
                NL.changeStrength(a, a.traits.includes('Outgoing') ? -6 : 5);
                NL.keeperReaction(world, 'refusal', 'kept-circle');
                text = `You keep the circle as it is. ${a.name} accepts the choice, though they may not feel the same way about it.`;
            }
        } else if (event.type === 'conflict' && b) {
            NL.changeTie(world, a, b, -4, 15);
            if (choiceId === 'neutral') {
                const leaving = [];
                for (const data of [a, b]) {
                    NL.changeStrength(
                        data,
                        data.traits.includes('Sensitive') ? -12 : -6
                    );
                    data.relationshipState = 'strained';
                    if (data.strength < 25)
                        leaving.push(
                            ...(event.vulnerable
                                ? NL.cascadeCandidates(world, data)
                                : [data])
                        );
                }
                if (leaving.length)
                    NL.departConnectedGroup(
                        world,
                        leaving,
                        'conflict',
                        choice.storyAction
                    );
                else
                    text =
                        'Neither friend hears an answer from you. They both stay for now, but silence has left the disagreement unresolved.';
            } else {
                const supported = choiceId === 'a' ? a : b,
                    other = choiceId === 'a' ? b : a;
                NL.changeStrength(supported, 8);
                NL.changeStrength(
                    other,
                    other.traits.includes('Loyal')
                        ? -10
                        : other.traits.includes('Sensitive')
                          ? -30
                          : -18
                );
                other.relationshipState = 'strained';
                const repeated =
                    other.history.filter(
                        (h) =>
                            h.type === 'choice' &&
                            h.event === 'conflict' &&
                            h.storyAction !== `support ${other.name}`
                    ).length >= 2;
                if (other.strength < 25) {
                    const group = event.vulnerable
                        ? NL.cascadeCandidates(world, other, supported.id)
                        : [other];
                    NL.departConnectedGroup(
                        world,
                        group,
                        'conflict',
                        choice.storyAction,
                        repeated && other.traits.includes('Sensitive')
                            ? [other.id]
                            : []
                    );
                } else {
                    text = `${other.name} stays, but the disagreement remains. ${supported.name} knows where you stood; keeping both friendships will need more than that.`;
                    NL.renewFollowing(
                        world,
                        supported,
                        'support during conflict'
                    );
                }
            }
        }
        if (a.lifeStatus === 'present' && a.strength > originalStrength)
            NL.renewFollowing(world, a, 'relationship choice');
        if (text) NL.showNarrative(world, 'What remains', text);
        if (!world.narrative.current)
            world.narrative.current = world.narrative.queue.shift() || null;
        world.socialClock.nextAllowedAt =
            world.socialClock.time + world.c.SOCIAL.EVENT_GAP;
        world.revision++;
        return true;
    }
    function breakFriendship(world, data, cause) {
        if (!data.meaningfulFriend || NL.isBloodRelative(data)) return false;
        data.meaningfulFriend = false;
        data.relationship = 'FORMER FRIEND';
        data.relationshipState = 'broken';
        NL.stopFollowing(data);
        NL.recordInteraction(world, data, 'friendship-ended', { cause });
        world.revision++;
        return true;
    }
    function reduceFamilyEncounters(world, data, cause) {
        if (!NL.isBloodRelative(data) || data.permanentlyGone || data.encountersLeft <= 1) return false;
        const before = data.encountersLeft;
        data.encountersLeft = Math.max(1, Math.floor(before * 0.8));
        if (data.encountersLeft === 7) data.encountersLeft = 6;
        NL.alignOpportunities(world, data);
        NL.recordInteraction(world, data, 'family-distance', { cause, before, after: data.encountersLeft, actor: 'player' });
        data.presenceFactor = 0.7;
        const view = world.views.get(data.id);
        if (view) { view.previousNumber = before; view.feedback = world.c.FEEDBACK_SECONDS; }
        world.revision++;
        return true;
    }
    Object.assign(NL, {
        friendsInWorld,
        breakFriendship,
        reduceFamilyEncounters,
        leaveFriend,
        updateDepartures,
        returnFriend,
        eligibleEventTypes,
        startFriendshipEvent,
        resolveFriendshipChoice
    });
})();
