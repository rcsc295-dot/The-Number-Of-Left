// Dialogue, expression and suspicion share the world's active clock.
(function (NL) {
    'use strict';
    // Ordinary reactions select a line and expression. Story time controls anger.
    const reactions = {
        assistance: [4, 'friendly', 'Let me help.'],
        defiance: [4,'angry-red','Why are you listening to them?'],
        notice: [1, 'neutral', ''],
        take: [2, 'neutral', 'One less meeting with them. One more to give.'],
        give: [2, 'friendly', 'Good. Keep someone you care about.'],
        idle: [1, 'curious', 'Are you waiting for someone?'],
        waiting: [1, 'suspicious', 'Nothing changes if you only watch.'],
        friendship: [2, 'friendly', 'See? You can make someone stay longer.'],
        circle: [2, 'friendly', 'These are the people worth keeping.'],
        family: [2, 'friendly', 'Some bonds were here before me.'],
        giving: [1, 'friendly', 'Keep them close.'],
        independent: [2, 'worried', 'Who told them they could decide?'],
        refusal: [2, 'friendly', 'A small circle. Keep it close.'],
        hurt: [3, 'worried', 'You took from someone you chose to keep?'],
        repeated: [3, 'upset-tears', 'Again? Look at them.'],
        loss: [3, 'worried', 'Where are they going?'],
        replace: [3, 'suspicious', 'How many people will you replace?'],
        influence: [2, 'suspicious', 'Why are you still taking?'],
        theft: [4, 'angry-red', 'That should not be possible.']
    };
    function keeperReaction(w, event, key, customLine) {
        const k = w.keeper;
        if (w.keeperReleased || (key && k.seen.has(key))) return;
        if (key) k.seen.add(key);
        const [priority, face, line] = reactions[event];
        const cue = {event, line:customLine || line, face, priority};
        if (k.until > w.time && priority < k.priority) {
            if (!k.pending.some(item => item.line === cue.line))
                k.pending = [...k.pending.slice(-1), cue];
            return;
        }
        if (k.until > w.time && priority === k.priority && k.line !== cue.line && priority === 2) {
            k.pending = [...k.pending.slice(-1), cue];
            return;
        }
        if(['friendship','assistance','hurt','family'].includes(event) && w.time>=(k.dockAt||0)){
            k.dock=((k.dock||0)+1)%3;k.dockAt=w.time+12;
        }
        Object.assign(k, cue, {until:w.time + 3.7});
    }
    function updateKeeperTemper(w, dt) {
        const k = w.keeper;
        if (w.keeperReleased || w.endingTriggered) return;
        if (w.lastActivity !== k.activity) {
            k.activity = w.lastActivity;
            k.idleSeconds = k.idleBeat = 0;
            k.pending = k.pending.filter(item => item.event !== 'idle' && item.event !== 'waiting');
        } else if (w.keeperObserving !== false) k.idleSeconds += dt;
        const beat = k.idleSeconds >= 44 ? 2 : k.idleSeconds >= 20 ? 1 : 0;
        if (beat > k.idleBeat) {
            k.idleBeat = beat;
            keeperReaction(w, beat === 1 ? 'idle' : 'waiting');
        }
        if (k.pending.length && w.time >= k.until + 0.35)
            Object.assign(k, k.pending.shift(), {until:w.time + 3.7});
        const event = w.socialClock.autonomousHistory.at(-1);
        if (event && event !== k.lastEvent) {
            k.lastEvent = event;
            if (event.completed && w.time >= k.nextIndependent) {
                keeperReaction(w, 'independent', 'npc-' + event.kind);
                k.nextIndependent = w.time + 24;
            }
        }
        NL.updateAssistance(w);
    }
    Object.assign(NL, {keeperReaction, updateKeeperTemper});
})(globalThis.NumberLeft);
