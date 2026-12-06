// Scripted memories have positions and displayed counts only. They never own gameplay tokens.
(function (NL) {
    const lines = [
        'I was the first to see them. Above each stranger, a number. How many times we would meet again.',
        'She always stopped at the bend. After a while I started waiting there, too.',
        'We walked home together so often I stopped looking. Then one evening I saw the one above her head.',
        'One stranger had four meetings left with me. I took one.',
        'I gave it to her. For one more evening, we took the long way home.',
        'I borrowed every evening I could. One morning I waited at the bend until dark.'
    ];
    NL.meetingActions=['Continue ▾','Continue ▾','Take · J','Give · K','Continue ▾','Continue ▾'];
    NL.promise = 'You want to see her again, don’t you? Collect 35 encounters for me. There are other endings to discover along the way. Follow my instructions, and I’ll bring her back.';
    NL.startMeeting = function(g) {
        g.scene='first-meeting';
        g.meetingScene={beat:0,age:0,time:0};
        g.input.releaseAll();
        g.syncUI();
        g.canvas.focus();
    };
    NL.advanceMeeting = function(g, automatic=false) {
        const m=g.meetingScene;
        if(g.scene!=='first-meeting' || (g.panel && !(automatic && g.panel==='control')) || g.paused || m.age<Math.max(m.beat===5?2.8:1.8,lines[m.beat].length*g.c.DIALOGUE.CHAR_SECONDS))return;
        if(++m.beat<lines.length){m.age=0;return;}
        g.meetingScene=null;
        if(g.keeperStory){g.keeperStory.enter('intro');return;}
        g.scene='question';g.introElapsed=0;g.ui['opening-question-title'].textContent='';g.syncUI();
    };
    NL.updateMeeting = function(g,dt,auto) {
        const m=g.meetingScene;m.age+=dt;m.time+=dt;
        const line=lines[m.beat];
        g.ui['meeting-line'].textContent=line.slice(0,Math.floor(m.age/g.c.DIALOGUE.CHAR_SECONDS));
        const next=g.ui['meeting-next'];
        next.hidden=m.age<Math.max(m.beat===5?2.8:1.8,line.length*g.c.DIALOGUE.CHAR_SECONDS);
        next.textContent=NL.meetingActions[m.beat];
        if(auto && m.age>line.length*g.c.DIALOGUE.CHAR_SECONDS+2)NL.advanceMeeting(g,true);
    };
    NL.drawMeeting = function(g,ctx) {
        const {beat,age,time}=g.meetingScene,e=NL.environment(g.c);
        NL.drawBackground(ctx,g.c);
        const blend=NL.smooth(Math.min(1,age/1.6));
        function person(x,y,filter,count,scarf=false,alpha=1) {
            ctx.save();ctx.globalAlpha=alpha;ctx.filter=filter;
            ctx.drawImage(NL.guideFigure,x-12,y-41,24,41);ctx.filter='none';
            if(scarf){ctx.fillStyle='#bc9357';ctx.fillRect(x-4,y-25,9,3);ctx.fillRect(x+2,y-24,3,8);}
            if(count!==null){ctx.fillStyle=g.c.PALETTE.ink;ctx.font='15px Georgia';ctx.textAlign='center';ctx.fillText(count,x,y-43);}
            ctx.restore();
        }
        if(!NL.guideFigure.naturalWidth)return;
        for(let i=0;i<12;i++)person(e.x+Math.cos(i*.53+time*.035)*e.rx*.76,e.y+Math.sin(i*.53+time*.035)*e.ry*.6,'opacity(.65)',i%4+1);
        const positions=[-135,-20,0,-65,0,0],prev=positions[Math.max(0,beat-1)];
        // Their daily walks develop a shared rhythm before the player goes back for a meeting.
        const walk=beat===1 ? 22*Math.sin(age*.7)*blend : 0;
        const x=e.x+NL.lerp(prev,positions[beat],blend)+walk;
        person(e.x-94,e.y+12,'none',beat<3?4:3);
        person(x,e.y+20,'brightness(.16)',null);
        const lastCount=age<.5?2:age<1.1?1:0;
        const fade=NL.smooth(NL.clamp((age-1.65)/1.1,0,1));
        person(e.x+32+walk+(beat===0?42*(1-blend):0),e.y+19,'none',[4,3,1,1,2,lastCount][beat],true,beat===5?1-fade:1);
        if((beat===3||beat===4)&&age<1.6){ctx.textAlign='center';ctx.fillStyle='#976e2d';ctx.font='16px Georgia';ctx.fillText('+1',NL.lerp(beat===3?e.x-94:x,beat===3?x:e.x+32,blend),e.y-30-12*Math.sin(blend*Math.PI));}
    };
})(globalThis.NumberLeft);
