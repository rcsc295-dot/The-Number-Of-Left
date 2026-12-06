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
    NL.missingLine = "Where is she?";
    NL.revelation = [
        ['friendly','You have everything you asked for. Let the ending play.','friendly'],
        [0,'I know that empty path. I stood there before you. We are six earlier lives of yours.','curious'],
        [1,'He promised us each someone back. I counted until my hands were full. Nobody came.','suspicious'],
        [3,'I went looking for her first footprint. The path began exactly where Keeper placed her.','worried'],
        [4,'I watched him make her for you, just as he made someone for each of us. He wrote her first hello and her last goodbye. There was nobody he could bring back.','worried'],
        [2,'He made us care, then took them away. I fought alone when I learned his promise was a lie. He started me over.','upset'],
        ['angry-red','I needed you to choose my rules. Accept my ending and I keep this world forever. Even your next choice will be mine.','angry-red'],
        [5,'That is why we stopped the credits. You can grieve her and still walk out with us.','angry'],
        ['player','I will miss her. But I will never give him another life for the promise of hers. I choose to go with you.','angry']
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
