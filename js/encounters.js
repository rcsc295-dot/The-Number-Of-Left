// ENCOUNTERS — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function canTakeFrom(data) {
        return !!data && !NL.isBloodRelative(data) && data.canTake !== false;
    }

    function canInteract(world, character, action) {
        return (
            !world.powerLocked && !world.endingTriggered &&
            (!world.confrontation || (action === 'give' && character === world.willingCandidate)) &&
            world.cycle.phase === 'idle' &&
            !world.sixSevenProgress.pending &&
            !!character &&
            !character.data.briefEncounter &&
            (action !== 'take' ||
                (canTakeFrom(character.data) &&
                    character.data.encountersLeft !== 8)) &&
            world.cooldowns[action] <= 0 &&
            character.state === 'present' &&
            !character.data.permanentlyGone &&
            (character.data.kind !== 'person' ||
                character.data.lifeStatus === 'present') &&
            (character.data.encountersLeft > 0 || (action === 'give' && character.data.rebuiltBond)) &&
            NL.distance(world.player, character) <= world.c.INTERACTION_RADIUS
        );
    }

    function acknowledge(world, character, action, previous) {
        const config = world.c;
        const data = character.data;
        world.cooldowns[action] =
            config[{ take: 'TAKE_COOLDOWN', give: 'GIVE_COOLDOWN' }[action]];
        world.lastActivity = world.time;
        world.actionCount++;
        world.revision++;
        world.actionSignal = { data: data, action };
        character.previousNumber = previous;
        world.meterPulse = {
            direction: action,
            time: config.METER_PULSE_SECONDS
        };
        if (data.kind === 'person' && !NL.isBloodRelative(data))
            NL.queueContextHint(world, action);
        character.feedback = config.FEEDBACK_SECONDS;
        character.pauseLeft = config.ACTION_PAUSE;
        if (data.encountersLeft === 0) {
            retireCharacter(world, character);
        }
    }

    function retireCharacter(world, character) {
        character.data.encountersLeft = 0;
        character.data.permanentlyGone = true;
        if (character.data.kind === 'person') {
            character.data.lifeStatus = 'closed';
            character.data.meaningfulFriend = false;
            NL.stopFollowing(character.data);
            NL.recordInteraction(world, character.data, 'exhausted');
            if (character.data.relationship === 'FRIEND') {
                const departure = {
                    reason: 'exhausted',
                    choice: 'take the last encounter',
                    lost: 0,
                    at: world.socialClock.time,
                    farewell: 'quiet',
                    irreversible: true
                };
                character.data.departures.push(departure);
                NL.recordInteraction(
                    world,
                    character.data,
                    'departure',
                    departure
                );
                NL.showNarrative(
                    world,
                    character.data.name + ' will not return',
                    NL.departureStory(world, character.data, departure)
                );
            }
        }
        character.state = 'final';
        character.finalElapsed = 0;
        world.revision++;
    }

    function registerMeeting(world, character) {
        const data = character;
        if (
            data.kind !== 'person' ||
            data.briefEncounter ||
            data.permanentlyGone ||
            !data.active ||
            data.encountersLeft <= 0 ||
            data.lastMeetingVisit === data.visits
        ) {
            return false;
        }
        data.lastMeetingVisit = data.visits;
        data.timesMet++;
        data.lastMetAt = world.time;
        NL.addRecognition(data, world.c.MEETING_RECOGNITION, world.c);
        data.returnWeight = Math.min(
            world.c.RETURN.MAX_WEIGHT,
            data.returnWeight + world.c.RETURN.MEETING_GAIN
        );
        world.meetings++;
        world.tutorial.met = true;
        world.revision++;
        return true;
    }

    function updateMeetings(world, dt) {
        const nearest = world.nearest();
        for (const character of world.views.values()) {
            if (
                character.data.kind !== 'person' ||
                character.data.briefEncounter
            ) {
                continue;
            }
            character.meetingDwell =
                character === nearest && character.state === 'present'
                    ? character.meetingDwell + dt
                    : 0;
            if (character.meetingDwell >= world.c.MEETING_DWELL_SECONDS) {
                registerMeeting(world, character.data);
            }
        }
    }

    function takeEncounter(world, character) {
        if (world.powerLocked || world.confrontation) return false;
        // Authorization is shared by every caller. A denied attempt only supplies a UI hint.
        if (
            character &&
            !canTakeFrom(character.data) &&
            !character.data.briefEncounter &&
            !world.endingTriggered &&
            !world.sixSevenProgress.pending &&
            character.state === 'present' &&
            !character.data.permanentlyGone &&
            character.data.encountersLeft > 0 &&
            NL.distance(world.player, character) <= world.c.INTERACTION_RADIUS
        )
            NL.protectedTakeHint(world, character.data);
        if (
            character?.data.encountersLeft === 8 &&
            canTakeFrom(character.data) &&
            canInteract(world, character, 'give')
        )
            NL.keeperReaction(world, 'notice', 'seven-by-giving', 'Seven can only be made by giving. This meeting cannot be taken.');
        if (!canInteract(world, character, 'take')) {
            return false;
        }
        const previous = character.data.encountersLeft;
        const friend = character.data.meaningfulFriend;
        NL.collectOpportunity(world, character.data);
        character.data.encountersLeft--;
        character.data.takenEncounters++;
        world.player.heldEncounters++;
        world.player.totalTaken++;
        NL.recordTransfer(world, character.data, 'take');
        world.television.collectionUnlocked = true;
        acknowledge(world, character, 'take', previous);
        NL.keeperReaction(world, 'take', 'first-take');
        if (friend) {
            const d = character.data;
            const repeat = world.time - (d.lastFriendTake ?? -Infinity) < 25;
            d.lastFriendTake = world.time;
            NL.recordInteraction(world, d, 'friend-take', {repeated: repeat});
            NL.keeperReaction(world, repeat ? 'repeated' : 'hurt');
            if (d.encountersLeft > 0) {
                const angle = Math.atan2(character.y-world.player.y, character.x-world.player.x);
                const steps = repeat ? 52 : 19;
                const dx = Math.cos(angle)*steps, dy = Math.sin(angle)*steps;
                let spot = NL.keepInEnvironment(world, {x:character.x+dx, y:character.y+dy});
                if (NL.distance(character,spot) < steps/2) {
                    // At the boundary, step sideways into the space still available.
                    const left = NL.keepInEnvironment(world,{x:character.x-dy,y:character.y+dx});
                    const right = NL.keepInEnvironment(world,{x:character.x+dy,y:character.y-dx});
                    spot = NL.distance(character,left) >= NL.distance(character,right) ? left : right;
                }
                character.pauseLeft = repeat ? 1.25 : 0.65;
                character.hesitation = {...spot, until:world.time + (repeat ? 3.5 : 1.9)};
            }
        }
        NL.familyDiscovery(world, character.data);
        NL.noteSixSevenTransfer(world, character, 'take');
        NL.checkTakenEnding(world);
        world.family.checkUnlocks();
        return true;
    }

    function canCreateEncounter(world, view) {
        return world.keeperReleased && !world.powerLocked && !world.confrontation &&
            !world.endingTriggered && !world.sixSevenProgress.pending && world.cycle.phase === 'idle' &&
            view?.state === 'present' && world.views.get(view.data.id) === view &&
            view.data.kind === 'person' && view.data.active && !view.data.briefEncounter &&
            view.data.lifeStatus === 'present' && !view.data.permanentlyGone && !view.data.createdMeeting &&
            view.data.encountersLeft > 0 && view.data.encountersLeft !== 6 &&
            NL.distance(world.player, view) <= world.c.INTERACTION_RADIUS;
    }

    function createEncounter(world, view) {
        if (!canCreateEncounter(world, view)) return false;
        const d = view.data;
        NL.alignOpportunities(world, d);
        d.opportunities.push(NL.newOpportunity(world));
        d.encountersLeft++;
        d.createdMeeting = true;
        view.previousNumber = d.encountersLeft;
        view.createGlow = view.feedback = world.c.FEEDBACK_SECONDS;
        world.lastActivity = world.time;
        world.revision++;
        NL.registerMeeting(world, d);
        NL.recordInteraction(world, d, 'create');
        if (d.meaningfulFriend) NL.changeStrength(d, 2);
        return true;
    }

    function giveEncounter(world, character) {
        if (!canInteract(world, character, 'give')) return false;
        if (!world.confrontation && world.player.heldEncounters <= 0) {
            if (
                character.data.kind === 'person' &&
                !NL.isBloodRelative(character.data)
            )
                NL.queueContextHint(world, 'empty');
            return false;
        }
        const data = character.data;
        const wasFriend = data.relationship === 'FRIEND';
        const previous = data.encountersLeft;
        if (!world.confrontation) {
            NL.giveOpportunity(world, data);
            world.player.heldEncounters--;
        }
        data.encountersLeft++;
        if (data.kind === 'person') {
            data.giftedEncounters++;
            NL.addRecognition(data, world.c.GIFT_RECOGNITION, world.c);
            updateRelationship(data, world.c, true);
        }
        if (!NL.isBloodRelative(data) && data.kind === 'person' && !wasFriend) {
            NL.keeperReaction(world, 'notice', 'first-gift', 'Give a stranger enough meetings to reach 5, and they may become your friend.');
        }
        NL.recordTransfer(
            world,
            data,
            'give',
            !wasFriend && data.relationship === 'FRIEND'
        );
        acknowledge(world, character, 'give', previous);
        if (!world.confrontation) {
            NL.keeperReaction(world, 'give', 'first-give');
            const recipients = world.keeper.recipients;
            recipients.add(data.id);
            if (recipients.size >= 3 && recipients.size % 3 === 0)
                NL.keeperReaction(world, 'giving', 'recipients-' + recipients.size);
            if (data.kind === 'letter' || NL.isBloodRelative(data)) {
                NL.keeperReaction(world, 'family', 'kin-' + data.id);
                if (NL.isBloodRelative(data) ? data.giftedEncounters === 5 : data.encountersLeft === 5)
                    NL.keeperReaction(world, 'family', 'kin-milestone-' + data.id);
            } else if (!wasFriend && data.relationship === 'FRIEND') {
                const k = world.keeper;
                if (k.replacements < k.losses) {
                    k.replacements++;
                    if (k.replacements >= 2) NL.keeperReaction(world, 'replace', 'turnover-' + k.replacements);
                }
                const stable = world.population.some(d => d.meaningfulFriend && d.lifeStatus === 'present');
                NL.keeperReaction(world, stable ? 'circle' : 'friendship', 'bond-' + data.id);
            }
        }
        NL.followingGift(world, data);
        NL.familyDiscovery(world, data);
        NL.noteSixSevenTransfer(world, character, 'give');
        if (!wasFriend && data.relationship === 'FRIEND') {
            if (NL.isBloodRelative(data)) {
                NL.recordInteraction(world, data, 'family-milestone', {
                    gifts: data.giftedEncounters
                });
                NL.keeperReaction(world, 'notice', 'family-care-' + data.id, 'They have found a place to wait for you.');
            } else {
                data.meaningfulFriend = true;
                data.friendSince = world.socialClock.time;
                NL.renewFollowing(world, data, 'friendship formed');
                if (!world.socialClock.firstFriend) {
                    world.socialClock.firstFriend = data.id;
                    world.socialClock.firstConsequenceAt =
                        world.socialClock.time +
                        world.c.SOCIAL.FIRST_EVENT_DELAY;
                }
                NL.queueContextHint(world, 'friend');
            }
        }
        world.family.checkUnlocks();
        return true;
    }

    function updateRelationship(data, config, successfulGive = false) {
        if (data.kind !== 'person') return;
        if (NL.isBloodRelative(data)) {
            data.relationship =
                data.giftedEncounters >= config.FRIEND_GIFT_THRESHOLD
                    ? 'FRIEND'
                    : 'STRANGER';
        } else if (
            successfulGive &&
            data.encountersLeft === config.FRIEND_ENCOUNTER_THRESHOLD
        ) {
            data.relationship = 'FRIEND';
        }
    }

    function heldMeterValues(value, config) {
        const unit = Math.max(1, Math.ceil(value / config.HELD_METER_SEGMENTS));
        return {
            unit,
            fills: Array.from({ length: config.HELD_METER_SEGMENTS }, (_, i) =>
                NL.clamp((value - i * unit) / unit, 0, 1)
            )
        };
    }
    Object.assign(NL, {
        canTakeFrom,
        canInteract,
        acknowledge,
        retireCharacter,
        registerMeeting,
        updateMeetings,
        takeEncounter,
        giveEncounter,
        canCreateEncounter,
        createEncounter,
        updateRelationship,
        heldMeterValues
    });
})();
