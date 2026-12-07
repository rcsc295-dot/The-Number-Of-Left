// SIX-SEVEN — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function displayedEncounters(character, config) {
        const progress = character.feedback
            ? 1 - character.feedback / config.FEEDBACK_SECONDS
            : 1;
        return progress < 0.28
            ? character.previousNumber
            : character.data.encountersLeft;
    }

    function eligibleOrdinaryPerson(character) {
        if (!character) return false;
        const data = character.data;
        return (
            data.kind === 'person' && !data.briefEncounter &&
            !NL.isBloodRelative(data) &&
            data.canTake !== false &&
            data.lifeStatus === 'present' &&
            data.active &&
            !data.permanentlyGone &&
            ['present', 'entering', 'leaving'].includes(character.state) &&
            data.encountersLeft > 0
        );
    }
    function visibleOrdinaryPerson(world, character) {
        return eligibleOrdinaryPerson(character) && visibleWorldFigure(world,character);
    }
    function visibleWorldFigure(world,character) {
        if (character.opacity <= 0)
            return false;
        // Keep both the small figure and its number inside the visible world.
        if (
            character.x < 12 ||
            character.x > world.c.WIDTH - 12 ||
            character.y < 48 ||
            character.y > world.c.HEIGHT - 8
        ) {
            return false;
        }
        return !world.spawnAvoidAreas.some(
            (area) =>
                area.right > character.x - 12 &&
                area.left < character.x + 12 &&
                area.bottom > character.y - 48 &&
                area.top < character.y + 8
        );
    }

    function resetSixSevenProgress(world) {
        world.sixSevenProgress = {
            sixId: null,
            pending: 0,
            figures: null
        };
    }
    function noteSixSevenTransfer(world, view, action) {
        if (view.data.kind !== 'person') return;
        view.data.giftedSeven = action === 'give' &&
            !world.confrontation && view.data.encountersLeft === 7;
        updateSixSevenDiscovery(world, 0);
    }
    function commitPair(world, six, seven) {
        const p = world.sixSevenProgress;
        p.sixId = six.data.id;
        p.figures = [six, seven].map((v) => ({
            id: v.data.id,
            number: v.data.encountersLeft,
            x: v.x,
            y: v.y - 37
        }));
        p.pending = world.c.SIX_SEVEN.PREVIEW_SECONDS;
        world.player.moveTarget = null;
        world.player.vx = world.player.vy = 0;
        NL.recordInteraction(world, seven.data, 'pair-complete', { with: p.sixId });
    }
    function checkSixSevenEnding(world) {
        if (world.completedEndings.has('six-seven')) return false;
        const p = world.sixSevenProgress;
        if (world.endingTriggered || !p.figures || p.pending > 0) return false;
        if (!NL.claimEnding(world, 'six-seven')) return false;
        world.sixSeven = {
            time: 0,
            figures: p.figures.map((figure) => {
                const view = world.views.get(figure.id);
                return view ? { ...figure, x: view.x, y: view.y - 37 } : figure;
            })
        };
        p.figures = null;
        return true;
    }
    function updateSixSevenDiscovery(world, dt) {
        if (world.completedEndings.has('six-seven') || world.endingTriggered ||
            world.cycle.phase !== 'idle' || world.confrontation || world.powerLocked) return;
        const p = world.sixSevenProgress;
        if (p.figures) {
            p.pending = Math.max(0, p.pending - dt);
            if (p.pending === 0) checkSixSevenEnding(world);
            return;
        }
        let six, seven;
        for (const view of world.views.values()) {
            if (!eligibleOrdinaryPerson(view) || view.opacity <= 0) continue;
            if (view.data.encountersLeft === 6 &&
                (!six || (view === world.views.get(p.sixId)))) six = view;
            if (view.data.encountersLeft === 7 && view.data.giftedSeven) seven ??= view;
        }
        if (six && seven && six.data.id !== seven.data.id) {
            commitPair(world, six, seven);
            return;
        }
        if (six?.data.id !== p.sixId && six) NL.recordInteraction(world, six.data, 'six-role');
        p.sixId = six?.data.id ?? null;
        if (!world.rebellion.unlocked && visibleOrdinaryPerson(world, six)) {
            NL.queueContextHint(world, 'six');
            if (world.time >= world.hints.sevenReminderAt) NL.queueContextHint(world, 'seven');
        }
    }
    function prepareSixSevenForTesting(world, six, seven) {
        world.developmentUsed = true;
        // Explicit developer presentation: bypass eligibility, then use the real ending/cleanup.
        // Snapshot existing figures rather than spawning or changing anyone's number.
        if (!NL.claimEnding(world, 'six-seven')) return false;
        resetSixSevenProgress(world);
        world.sixSeven = {
            time: 0,
            figures: [six, seven].map((view, i) => ({
                id: view?.data.id || null,
                number: i === 0 ? 6 : 7,
                x: view?.x ?? world.c.WIDTH * (i === 0 ? 0.3 : 0.7),
                y: view ? view.y - 37 : world.c.HEIGHT / 2
            }))
        };
        return true;
    }

    function updateSixSevenEnding(world, dt) {
        const timing = world.c.SIX_SEVEN;
        world.sixSeven.time += dt;
        return world.sixSeven.time >= timing.FADE_SECONDS + timing.GROW_SECONDS;
    }

    function drawSixSevenEnding(ctx, world, reducedMotion) {
        const config = world.c;
        const ending = world.sixSeven;
        const fade = NL.smooth(ending.time / config.SIX_SEVEN.FADE_SECONDS);
        const growth = NL.smooth(
            (ending.time - config.SIX_SEVEN.FADE_SECONDS) /
                config.SIX_SEVEN.GROW_SECONDS
        );
        // Everyone stays still. The figures disappear; only the two numerals remain.
        if (fade < 1) {
            for (const character of [world.player, ...world.views.values()]) {
                const opacity = character.opacity;
                character.opacity *= 1 - fade;
                if (character.data?.kind === 'letter') {
                    NL.drawLetter(ctx, character, config);
                } else {
                    const triggered = ending.figures.some(
                        (figure) => figure.id === character.data?.id
                    );
                    NL.drawCharacter(
                        ctx,
                        character,
                        config,
                        reducedMotion,
                        triggered ? null : undefined
                    );
                }
                character.opacity = opacity;
            }
        }
        ctx.save();
        ctx.fillStyle = config.PALETTE.ink;
        ctx.textAlign = 'center';
        ctx.font = `${NL.lerp(12, config.HEIGHT * 1.08, growth)}px Georgia, serif`;
        ending.figures.forEach((figure, index) => {
            // Separate the small numerals while the figures fade, before enlargement.
            const x = NL.lerp(
                figure.x,
                config.WIDTH * (index === 0 ? 0.3 : 0.7),
                fade
            );
            const y = NL.lerp(figure.y, config.HEIGHT * 0.8, growth);
            NL.drawLabel(ctx,String(figure.number), x, y);
        });
        ctx.restore();
    }
    Object.assign(NL, {
        resetSixSevenProgress,
        noteSixSevenTransfer,
        updateSixSevenDiscovery,
        prepareSixSevenForTesting,
        displayedEncounters,
        eligibleOrdinaryPerson, visibleOrdinaryPerson, visibleWorldFigure,
        checkSixSevenEnding,
        updateSixSevenEnding,
        drawSixSevenEnding
    });
})();
