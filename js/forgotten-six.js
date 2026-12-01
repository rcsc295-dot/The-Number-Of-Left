// The same six memories interrupt the credits, speak in the park and return in battle.
(function (NL) {
    'use strict';
    NL.memories = [
        ['The Believer','The Watcher','Stop following his instructions.','Not this time.'],
        ['The Collector','The Divider',"You don't need more numbers.",'We are more than numbers.'],
        ['The Rebel','The Punisher','Even his rules can be broken.', "We won't go back."],
        ['The Seeker','The Controller','Let others make their own choices.','We choose our own paths.'],
        ['The Rememberer','The Eraser',"Don't repeat the same life.",'We remember.'],
        ['The Hopeful','The Last Keeper','You can decide what happens next.', "We're still here."]
    ];
    NL.revelation = [
        ['friendly','Put my ending back.','friendly'],
        [4,'We are not strangers. We are the lives you have already lived.','curious'],
        [0,'I trusted him. I thought his rules would keep everyone safe.','curious'],
        [1,"I collected every number I could. It still wasn't enough.",'suspicious'],
        [2,'I fought him alone. He took everything from me.','worried'],
        [3,'I searched for another way out. Every path led back here.','worried'],
        [4,'I remember every ending. He always sends us back.','upset'],
        ['angry-red','I gave you this world. You will obey its rules.','angry-red'],
        [5,'We failed alone. Perhaps together, we can change the ending.','angry']
    ];
    NL.makeMemories = function(w) {
        return w.c.CYCLE_PALETTES.map((palette,i)=>{
            const data=new NL.CharacterData('memory-'+palette.name,null,w.rng,w.c);
            data.name=palette.name+' · '+NL.memories[i][0];
            const view=new NL.CharacterView(data,0,0,w.rng,w.c);
            view.visual.bodyColor=palette.body;
            view.visual.memoryIndex=i;
            return view;
        });
    };
    NL.collectionScore = w => Math.min(w.c.COLLECTION_THRESHOLD,w.collectedIds.size + w.assistance.granted);
    NL.updateAssistance = function(w) {
        const a=w.assistance, gift=w.c.KEEPER_ASSISTANCE[a.index];
        if (w.rebellion.unlocked || w.universePending || w.endingTriggered || !gift || w.time<a.next || NL.collectionScore(w)<gift[0] || w.completedEndings.has('time') || w.keeperReleased) return;
        const amount=Math.min(gift[1],Math.max(0,w.c.COLLECTION_THRESHOLD-NL.collectionScore(w)));
        a.index++;
        if (!amount) return;
        a.granted+=amount;
        a.next=w.time+3;
        a.amount=amount;
        // These held tokens remain usable, but taking one back never earns a second point.
        for (let i=0;i<amount;i++) w.player.opportunities.push('keeper-'+a.granted+'-'+i);
        w.player.heldEncounters+=amount;
        w.meterPulse={direction:'take',time:w.c.METER_PULSE_SECONDS};
        NL.keeperReaction(w,'assistance',null,['Let me help.', "You’re getting closer.",'Almost there.'][a.index-1]);
        if (NL.collectionScore(w)>=w.c.COLLECTION_THRESHOLD) w.universePending=true;
    };
})(globalThis.NumberLeft);
