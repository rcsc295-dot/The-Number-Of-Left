// ENDINGS — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    const ENDING_DEFINITIONS = [
        {
            id: 'family',
            name: 'FAMILY',
            action: 'family-end',
            label: 'FAMILY',
            hint: 'Some bonds are written in letters rather than numbers.',
            icon: 'letters'
        },
        {
            id: 'six-seven',
            name: 'SIX SEVEN',
            action: 'six-seven-end',
            label: 'SIX SEVEN',
            hint: 'Sometimes, one number is waiting for another.',
            icon: 'pair'
        },
        {
            id: 'time',
            name: 'I Am the Universe',
            action: 'time-end',
            label: 'I AM THE UNIVERSE',
            hint: 'What remains when every borrowed moment belongs to you?',
            icon: 'universe'
        }, {
            id: 'recreation', name: 'Re-Creation', icon: 'recreation',
            hint: 'Some meetings survive the count.'
        }
    ];
    function claimEnding(world, kind) {
        if (
            world.endingTriggered ||
            world.cycle.phase !== 'idle' ||
            world.completedEndings.has(kind) ||
            !ENDING_DEFINITIONS.some((ending) => ending.id === kind)
        ) {
            return false;
        }
        world.endingSnapshot = {
            spawningEnabled: world.spawningEnabled,
            familyNextSpawn: world.family.nextSpawnAt,
            player: { x: world.player.x, y: world.player.y, opacity: world.player.opacity,
                assimilation: world.player.assimilation },
            letters: world.family.letters.map((d) => {
                const v = world.views.get(d.id);
                return { id: d.id, state: d.state, view: v && { x: v.x, y: v.y, opacity: v.opacity } };
            })
        };
        world.endingTriggered = kind;
        // Narrative and relationship records remain paused in the real world.
        world.spawningEnabled = false;
        world.player.moveTarget = null;
        world.player.vx = 0;
        world.player.vy = 0;
        world.player.moving = false;
        for (const character of world.views.values()) {
            character.moving = false;
        }
        world.family.nextSpawnAt = Infinity;
        world.hints.current = null;
        world.hints.queue.length = 0;
        return true;
    }

    function checkTakenEnding(world) {
        if (!world.keeperReleased && world.universePending && !world.sixSevenProgress.pending && claimEnding(world, 'time')) {
            world.universePending = false;
        }
    }

    class TimeEnding {
        constructor(world) {
            this.world = world;
            this.time = 0;
            this.stage = 0;
            this.phaseTime = 0;
            this.phase = 'center';
            this.opacity = 0;
            this.caption = '';
            const c = world.c,
                e = NL.environment(c),
                timing = c.UNIVERSE;
            this.center = { x: e.x, y: e.y };
            this.origin = { x: world.player.x, y: world.player.y };
            this.stages = [
                ['center', timing.CENTER_SECONDS],
                ['gather', timing.GATHER_SECONDS],
                ['crowd', timing.CROWD_SECONDS],
                ['disappear', timing.DISAPPEAR_SECONDS],
                ['collapse', timing.COLLAPSE_SECONDS],
                ['void', timing.VOID_SECONDS]
            ];
            const known = world.population.filter(
                (d) => d.relationship === 'FRIEND' || NL.isBloodRelative(d)
            );
            const ordinary = world.population.filter((d) => !known.includes(d));
            const sources = [...new Set([...world.views.values()].map((v) => v.data).concat(known, world.family.letters, ordinary))];
            // Presentation-only figures: never registered in the economy, roster or relationship graph.
            for (const template of [
                ...NL.FAMILY_CHARACTERS,
                ...NL.SPECIAL_CHARACTERS,
                NL.AFFECTION_CHARACTER
            ]) {
                if (!sources.some((d) => d.template?.key === template.key)) {
                    const data = new NL.CharacterData(
                        'ending-' + template.key,
                        template,
                        world.rng,
                        c
                    );
                    data.strength = 0;
                    data.follow = { remaining: 0, vx: 0, vy: 0 };
                    sources.unshift(data);
                }
            }
            const echoes = ordinary.length ? ordinary : known;
            this.figures = [];
            const count = Math.max(timing.CROWD_COUNT, sources.length);
            for (let i = 0; i < count; i++) {
                const data =
                    i < sources.length
                        ? sources[i]
                        : echoes[(i - sources.length) % echoes.length];
                const original =
                    i < sources.length ? world.views.get(data.id) : null;
                const angle = i * 2.399963;
                const radius = Math.sqrt(0.045 + (0.86 * (i + 0.5)) / count);
                const entry = original || {
                    x: e.x + Math.cos(angle) * e.rx * 1.08,
                    y: e.y + Math.sin(angle) * e.ry * 1.2
                };
                const view = new NL.CharacterView(
                    data,
                    entry.x,
                    entry.y,
                    world.rng,
                    c
                );
                view.state = 'gathering';
                view.tx = e.x + Math.cos(angle) * radius * e.rx;
                view.ty = e.y + Math.sin(angle) * radius * e.ry;
                // Leave a small clear space at the centre so the player stays readable.
                if (Math.hypot(view.tx - e.x, view.ty - e.y) < 34) {
                    view.tx = e.x + Math.cos(angle) * 36;
                    view.ty = e.y + Math.sin(angle) * 36;
                }
                view.visual.bodyColor = data.visitorColour || world.palette.body;
                const speedFactor =
                    view.visual.movementStyle === 'slow'
                        ? c.SPECIAL.SLOW
                        : view.visual.movementStyle === 'quick'
                          ? c.SPECIAL.QUICK
                          : 1;
                view.speed =
                    Math.max(
                        85,
                        Math.hypot(view.tx - view.x, view.ty - view.y) / (timing.GATHER_SECONDS * 0.55)
                    ) / speedFactor;
                view.enterAt = (i / count) * timing.GATHER_SECONDS * 0.4;
                view.originalOpacity = original?.opacity || 0;
                view.opacity = view.originalOpacity;
                view.radius = radius;
                this.figures.push(view);
            }
            // Disappearance travels inward; each person has their own start time.
            const disappearing = [...this.figures].sort(
                (a, b) => b.radius - a.radius
            );
            disappearing.forEach((view, index) => {
                view.disappearAt =
                    (index / count) * (timing.DISAPPEAR_SECONDS - 0.6);
            });
        }

        update(dt) {
            this.time += dt;
            this.phaseTime += dt;
            while (
                this.stage < this.stages.length &&
                this.phaseTime >= this.stages[this.stage][1]
            ) {
                this.phaseTime -= this.stages[this.stage][1];
                this.stage++;
            }
            if (this.complete) return;
            this.phase = this.stages[this.stage][0];
            const w = this.world,
                t = this.phaseTime;
            const progress =
                this.phase === 'center'
                    ? NL.smooth(t / w.c.UNIVERSE.CENTER_SECONDS)
                    : 1;
            w.player.x = NL.lerp(this.origin.x, this.center.x, progress);
            w.player.y = NL.lerp(this.origin.y, this.center.y, progress);
            w.player.moving = this.phase === 'center' && progress < 1;
            if (w.player.moving) w.player.step += dt * 11;
            for (const view of this.figures) {
                if (this.phase === 'gather') {
                    const age = t - view.enterAt;
                    if (age >= 0) {
                        view.opacity = NL.lerp(
                            view.originalOpacity,
                            1,
                            NL.smooth(age / 0.6)
                        );
                        w.updateCharacter(view, dt);
                    }
                } else {
                    view.moving = false;
                    if (this.phase === 'crowd') view.opacity = 1;
                    if (this.phase === 'disappear')
                        view.opacity =
                            1 - NL.smooth((t - view.disappearAt) / 0.6);
                    if (['collapse', 'void', 'dawn'].includes(this.phase))
                        view.opacity = 0;
                }
                if (view.walk) NL.updateWalkAnimation(view, dt);
            }
            this.opacity =
                this.phase === 'collapse'
                    ? NL.smooth(t / w.c.UNIVERSE.COLLAPSE_SECONDS)
                    : this.phase === 'void'
                      ? 1
                      : this.phase === 'dawn'
                        ? 1 - NL.smooth(t / w.c.UNIVERSE.DAWN_SECONDS)
                        : 0;
            w.player.opacity = 1 - this.opacity;
            if (this.phase === 'collapse' || this.phase === 'void')
                w.player.assimilation = w.endingSnapshot.player.assimilation * (1 - this.opacity);
            if (this.phase === 'dawn')
                w.player.assimilation = w.endingSnapshot.player.assimilation;
            if (this.phase === 'dawn')
                for (const view of this.figures) view.opacity = 0;
            this.caption = this.phase === 'crowd' ? 'I own the universe.' : this.phase === 'disappear' ? NL.missingLine : '';
        }

        get complete() {
            return this.stage >= this.stages.length;
        }
    }

    Object.assign(NL, {
        ENDING_DEFINITIONS,
        claimEnding,
        checkTakenEnding,
        TimeEnding
    });
})();
