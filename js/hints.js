// HINTS — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    function showFamilyWarning(world) {
        if (!world.familyWarning.active) {
            world.familyWarning.active = true;
            world.familyWarning.time = 0;
        }
    }

    function updateFamilyWarning(world, dt) {
        const warning = world.familyWarning;
        if (!warning.active) {
            return;
        }
        warning.time += dt;
        const timing = world.c.FAMILY_WARNING;
        if (warning.time >= timing.FADE_IN + timing.HOLD + timing.FADE_OUT) {
            warning.active = false;
        }
    }

    function familyWarningOpacity(world) {
        const timing = world.c.FAMILY_WARNING;
        const time = world.familyWarning.time;
        return Math.min(
            NL.smooth(time / timing.FADE_IN),
            1 -
                NL.smooth(
                    (time - timing.FADE_IN - timing.HOLD) / timing.FADE_OUT
                )
        );
    }

    const CONTEXT_HINTS = {
        move: 'Keep someone in your world. Click or use WASD to move closer.',
        approach:
            'The number is how many meetings remain. J takes one; K gives one.',
        passing: 'Some meetings only happen once. Who would you like to keep?',
        take: 'One meeting is yours to give with K. The television counts the meetings you collect.',
        empty: 'You cannot give what you do not hold. J takes a meeting from an ordinary stranger.',
        give: 'Help a stranger reach exactly 5 with K. A friendship can begin there.',
        friend: 'Someone can stay longer now. Open RELATIONSHIPS to discover their SELF PROFILE.',
        family: 'Someone from your family is here. Give them time with K; their meetings cannot be taken.',
        choice: 'This is someone you chose to keep. Life continues while you decide.',
        six: 'You saw a Six. Some numbers are clues; Seven must be made by giving to someone else.',
        unusual: 'This one seems different.',
        following: 'It seems to want to stay with you.'
    };

    function queueContextHint(world, name) {
        const hints = world.hints;
        if (hints.seen.has(name)) return;
        hints.seen.add(name);
        // Later milestones replace lessons the player has already demonstrated.
        const obsolete =
            {
                take: ['empty', 'approach'],
                give: ['empty', 'approach'],
                friend: ['empty', 'approach', 'give']
            }[name] || [];
        hints.queue = hints.queue.filter((id) => !obsolete.includes(id));
        if (obsolete.includes(hints.current)) hints.current = null;
        if (
            hints.current !== 'choice' &&
            ['empty', 'family', 'friend', 'choice'].includes(name)
        ) {
            if (hints.current) hints.queue.unshift(hints.current);
            hints.current = name;
            hints.time = 0;
            hints.gap = 0;
        } else hints.queue.push(name);
    }

    // Shared by presentation and its clock, so hidden guidance never expires unread.
    function contextHintVisible(world) {
        const name = world.hints.current;
        return (
            !!name &&
            !world.endingTriggered &&
            !world.sixSevenProgress.pending &&
            (!world.narrative.current ||
                (world.narrative.current.kind === 'decision' &&
                    name === 'choice')) &&
            !(
                NL.isBloodRelative(world.selected?.data) &&
                ['approach', 'empty', 'take', 'give', 'friend'].includes(name)
            )
        );
    }

    function updateContextHints(world, dt) {
        const hints = world.hints;
        if (
            hints.current === 'choice' &&
            world.narrative.current?.kind !== 'decision'
        ) {
            hints.current = null;
            hints.gap = 2.5;
        }
        if (contextHintVisible(world)) {
            hints.time += dt;
            if (hints.time >= world.c.CONTEXT_HINT_DURATION) {
                hints.current = null;
                hints.time = 0;
                hints.gap = 2.5;
            }
        }
        if (!hints.current) {
            hints.gap = Math.max(0, hints.gap - dt);
            if (!hints.gap && hints.queue.length) {
                hints.current = hints.queue.shift();
                hints.time = 0;
            }
        }
    }
    Object.assign(NL, {
        showFamilyWarning,
        updateFamilyWarning,
        familyWarningOpacity,
        CONTEXT_HINTS,
        contextHintVisible,
        queueContextHint,
        updateContextHints
    });
})();
