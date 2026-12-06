// HINTS — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    const CONTEXT_HINTS = {
        motivation:
            'Every number is a future meeting. Who will you spend yours on?',
        rebirth: 'A new world begins. What will you do with the meetings ahead?',
        cycle: 'The world begins again. The people you know, and the time you have gathered, remain.',
        move: 'J takes a meeting. K gives it away.',
        approach:
            'J takes a future meeting with you. K gives it away.',
        passing: 'Some meetings only happen once. Who would you like to keep?',
        take: 'One meeting is yours to give with K. The television counts toward the 35 I need to bring her back.',
        empty: 'You cannot give what you do not hold. J takes a meeting from an ordinary stranger.',
        give: 'Help a stranger reach exactly 5 with K. A friendship can begin there.',
        friend: 'Someone can stay longer now. Open RELATIONSHIPS to discover their SELF PROFILE.',
        family: 'Family keeps count of your gifts. Give five times and they may wait for you.',
        choice: 'This is someone you chose to keep. Life continues while you decide.',
        six: 'Perhaps six is waiting for seven.',
        seven: 'Try giving someone enough meetings to reach seven.',
        unusual: 'Give each letter enough meetings to reach five. Let them follow you.',
        colour: 'That colour. I thought I had put it away.',
        following: 'It seems to want to stay with you.'
    };

    const endingHints = new Set(['six','seven','unusual']);
    function endingHintAvailable(w,name) {
        if (w.rebellion.unlocked) return false;
        if (name === 'unusual') return !w.completedEndings.has('family') &&
            w.family.letters.some(d => !d.activated && w.views.has(d.id));
        const six=w.views.get(w.sixSevenProgress.sixId);
        return !w.completedEndings.has('six-seven') && !w.sixSevenProgress.figures &&
            NL.visibleOrdinaryPerson(w,six) && (name!=='seven' || [...w.views.values()].some(v =>
                v!==six && v.data.encountersLeft<=6 && NL.visibleOrdinaryPerson(w,v)));
    }
    function queueContextHint(world, name) {
        const hints = world.hints;
        if ((world.keeperReleased && !endingHints.has(name)) || hints.seen.has(name) || (endingHints.has(name) && !endingHintAvailable(world,name))) return;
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
            hints.current !== 'choice' && !endingHints.has(hints.current) &&
            (endingHints.has(name) || ['empty', 'family', 'friend', 'choice'].includes(name))
        ) {
            if (hints.current) hints.queue.unshift(hints.current);
            hints.current = name;
            hints.time = 0;
            hints.gap = 0;
        } else if (endingHints.has(name)) hints.queue.unshift(name);
        else hints.queue.push(name);
    }

    // Shared by presentation and its clock, so hidden guidance never expires unread.
    function contextHintVisible(world) {
        const name = world.hints.current;
        return (
            (!world.keeperReleased || endingHints.has(name)) && !!name &&
            (world.keeper.until <= world.time || (endingHints.has(name) && world.keeper.priority < 3)) &&
            (!endingHints.has(name) || (endingHintAvailable(world,name) && !world.television.completion &&
                (name==='unusual' || !(world.television.qualifiedUntil>world.time)))) &&
            world.cycle.phase === 'idle' &&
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
        if (world.selected?.data.visitorColour && !hints.seen.has('colour'))
            queueContextHint(world, 'colour');
        if (
            hints.current === 'choice' &&
            world.narrative.current?.kind !== 'decision'
        ) {
            hints.current = null;
            hints.gap = 2.5;
        }
        if (endingHints.has(hints.current) && !endingHintAvailable(world,hints.current)) {
            if (!hints.time) hints.seen.delete(hints.current);
            hints.current=null;
        }
        if (contextHintVisible(world)) {
            if (hints.current==='six' && hints.sevenReminderAt===undefined)
                hints.sevenReminderAt=world.time+20;
            hints.time += dt;
            if (hints.time >= (endingHints.has(hints.current) ? 7 : world.c.CONTEXT_HINT_DURATION)) {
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
        CONTEXT_HINTS, endingHints,
        contextHintVisible,
        queueContextHint,
        updateContextHints
    });
})();
