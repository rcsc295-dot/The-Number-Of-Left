// Place invitations open deliberately through the Keeper. Existing social systems resolve each trip.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function initializePlaces(world) {
        world.places = { active: false, city: 0, lastUsed: {}, markers: [] };
    }
    function spawnPlace(world, id) {
        const positions = {
            car: [-0.7, 0.15, 'CAR'],
            house: [0.68, 0.12, 'HOME'],
            city: [0.4, 0.7, 'DIFFERENT CITY']
        };
        if (!world.places.active || !positions[id]) return false;
        if (world.places.markers.some((place) => place.id === id)) return true;
        const e = NL.environment(world.c),
            [x, y, label] = positions[id];
        const point = NL.keepInEnvironment(world, {
            x: e.x + e.rx * x,
            y: e.y + e.ry * y
        });
        world.places.markers.push({ id, label, ...point });
        world.revision++;
        return true;
    }
    function removePlace(world, id) {
        world.places.markers = world.places.markers.filter(
            (place) => place.id !== id
        );
        delete world.places.lastUsed[id];
        if (world.narrative.current?.type === 'place-' + id) NL.expireNarrative(world,'place-removed');
        world.revision++;
    }
    function clearPlaces(world) {
        for (const id of ['car', 'house', 'city']) removePlace(world, id);
        world.places.city = 0;
        world.places.lastUsed = {};

    }

    // The optional epilogue owns these markers and its location-specific messages.
    function setEpiloguePlaces(world, active) {
        const places = world.places;
        if (places.active === active || (active && !world.keeperReleased)) return;
        places.active = active;
        if (active) {
            for (const id of ['car', 'house', 'city']) spawnPlace(world, id);
        } else {
            places.markers.length = 0;
            const belongsToPlace = event => event?.type?.startsWith('place-') || event?.type === 'life-move';
            world.narrative.queue = world.narrative.queue.filter(event => !belongsToPlace(event));
            if (belongsToPlace(world.narrative.current)) NL.expireNarrative(world, 'left-epilogue');
        }
        world.revision++;
    }
    function openPlace(world, id) {
        if (
            !world.places.active || world.confrontation || world.endingTriggered ||
            NL.narrativeBlocking(world) ||
            world.sixSevenProgress.pending ||
            !world.places.markers.some(p => p.id === id && NL.distance(world.player,p) <= world.c.INTERACTION_RADIUS)
        )
            return false;
        if (
            world.time - (world.places.lastUsed[id] ?? -Infinity) <
            world.c.ENVIRONMENT_EVENT_COOLDOWN
        ) {
            return false;
        }
        const invitations = {
            car: 'Take a drive and meet someone new?',
            house: 'Invite your friends over?',
            city: 'Move to another city with your friends?'
        };
        world.narrative.current = {
            kind: 'decision', type: 'place-' + id, title: 'An invitation', text: invitations[id],
            ids: [], choices: [{id:'yes',label:'YES'}, {id:'no',label:'NO'}], elapsed:0
        };
        world.places.lastUsed[id] = world.time;
        world.player.moveTarget = null;
        world.player.vx = world.player.vy = 0;
        return true;
    }
    function introducePerson(world, host) {
        if (world.population.length >= world.c.DEV_MAX_POPULATION) return null;
        let data = host?.connections
            .map((id) => world.population.find((d) => d.id === id))
            .find(
                (d) =>
                    d &&
                    !d.active &&
                    d.lifeStatus === 'present' &&
                    !d.permanentlyGone
            );
        if (!data) {
            data = new NL.CharacterData(
                'person-' +
                    String(world.population.length + 1).padStart(2, '0'),
                null,
                world.rng,
                world.c
            );
            NL.initializeIdentity(world, data);
            NL.alignOpportunities(world, data);
        }
        if (!world.recurrence.arrive(data, true)) {
            if (!world.population.includes(data)) world.usedNames.delete(data.name);
            return null;
        }
        if (!world.population.includes(data)) world.population.push(data);
        if (host) {
            NL.connectPeople(world, host, data, 75);
            NL.recordInteraction(world, host, 'introduction', {
                person: data.id
            });
        }
        return data;
    }
    function resolvePlaceChoice(world, choiceId) {
        const event = world.narrative.current;
        if (
            !world.places.active || event?.kind !== 'decision' || !event.type.startsWith('place-') ||
            !event.choices.some((c) => c.id === choiceId)
        )
            return false;
        const place = event.type.slice(6);
        world.narrative.current = null;
        world.places.lastUsed[place] = world.lastActivity = world.time;
        world.narrative.history.push({type:event.type, choice:choiceId, actor:'player', at:world.socialClock.time});
        world.narrative.history = world.narrative.history.slice(-40);
        const people = NL.friendsInWorld(world),
            host = people[0] || NL.currentFollowers(world)[0];
        const action = event.choices.find((c) => c.id === choiceId).label;
        for (const d of people)
            NL.recordInteraction(world, d, 'environment', {
                place,
                choice: action,
                city: world.places.city
            });
        let text = 'You leave the decision for another time.';
        if (choiceId === 'yes' && place === 'car') {
            const person = introducePerson(world, host);
            text = person ? (host ? host.name + ' introduces someone new.' : 'Someone new joins you after the drive.') :
                'There is no room for another arrival just now.';
        } else if (choiceId === 'yes' && place === 'house') {
            const group = people;
            for (const d of group) {
                NL.changeStrength(d,7);
                NL.renewFollowing(world,d,'afternoon at home');
            }
            for (let i = 1; i < group.length; i++)
                NL.changeTie(world, group[i - 1], group[i], 8, -8);
            text = group.length
                ? `${group.map((d) => d.name).join(', ')} ${group.length === 1 ? 'stays' : 'stay'} for the afternoon. ${group.length > 1 ? 'Some of your friends get to know each other better.' : 'You make room for a quieter conversation.'}`
                : 'The house is quiet. There will be space for company when you have met someone.';
        } else if (choiceId === 'yes' && place === 'city') {
            const leaving = [],
                staying = [];
            world.places.city++;
            for (const d of people) {
                const comes =
                    (d.traits.includes('Loyal') || d.strength >= 60) &&
                    !d.traits.includes('Independent');
                if (comes) {
                    staying.push(d);
                    NL.renewFollowing(world, d, 'shared move');
                } else leaving.push(d);
            }
            // Physical distance need not erase emotional strength. Independent friends may choose to stay.
            if (leaving.length)
                NL.departConnectedGroup(
                    world,
                    leaving,
                    'relocation',
                    'invite friends to move with you',
                    [],
                    'unfinished'
                );
            for (const d of staying) d.location = world.places.city;
            for (const v of [...world.views.values()])
                if (
                    v.data.kind === 'person' &&
                    v.data.relationship !== 'FRIEND' &&
                    v.data.follow.remaining <= 0 &&
                    v.state === 'present'
                )
                    world.recurrence.depart(v);
            const arrival = introducePerson(world, staying[0]);
            text = `The markers now point to city ${world.places.city + 1}. ${staying.length ? staying.map((d) => d.name).join(', ') + ' came with you.' : 'You arrive without a travelling companion.'} ${arrival ? 'You meet ' + arrival.name + ' here.' : 'New people may appear here.'} Distance does not erase the friendships you left behind.`;
        }
        NL.showNarrative(world, event.title, text).type = event.type;
        world.socialClock.nextAllowedAt =
            world.socialClock.time + world.c.SOCIAL.EVENT_GAP;
        world.revision++;
        return true;
    }
    function drawPlaces(ctx, world) {
        ctx.save();
        ctx.strokeStyle = '#31524770';
        ctx.fillStyle = '#315247';
        ctx.lineWidth = 1.5;
        ctx.font = '9px Arial';
        ctx.textAlign = 'center';
        for (const p of world.places.markers) {
            ctx.save();
            ctx.translate(p.x, p.y);
            if (p.id === 'car') {
                ctx.strokeRect(-16, -12, 32, 11);
                ctx.beginPath();
                ctx.moveTo(-11, -12);
                ctx.lineTo(-6, -20);
                ctx.lineTo(8, -20);
                ctx.lineTo(13, -12);
                ctx.stroke();
                for (const x of [-10, 10]) {
                    ctx.beginPath();
                    ctx.arc(x, 1, 3, 0, Math.PI * 2);
                    ctx.stroke();
                }
            } else if (p.id === 'house') {
                ctx.strokeRect(-12, -17, 24, 20);
                ctx.beginPath();
                ctx.moveTo(-16, -17);
                ctx.lineTo(0, -30);
                ctx.lineTo(16, -17);
                ctx.stroke();
                ctx.strokeRect(-3, -7, 6, 10);
            } else {
                ctx.beginPath();
                ctx.moveTo(0, -23);
                ctx.lineTo(0, 5);
                ctx.moveTo(-18, -22);
                ctx.lineTo(14, -22);
                ctx.lineTo(20, -17);
                ctx.lineTo(14, -12);
                ctx.lineTo(-18, -12);
                ctx.closePath();
                ctx.stroke();
            }
            NL.drawLabel(ctx,p.label, 0, 18);
            ctx.restore();
        }
        if (world.places.city) {
            ctx.font = '11px Georgia';
            NL.drawLabel(ctx,
                'City ' + (world.places.city + 1),
                world.c.WIDTH / 2,
                NL.environment(world.c).y + NL.environment(world.c).ry - 12
            );
        }
        ctx.restore();
    }
    Object.assign(NL, {
        initializePlaces,
        spawnPlace,
        removePlace,
        clearPlaces,
        setEpiloguePlaces,
        openPlace,
        introducePerson,
        resolvePlaceChoice,
        drawPlaces
    });
})();
