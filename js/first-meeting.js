// The park memory owns its cast and its practice inventory. Only the final foot position carries over.
(function (NL) {
    'use strict';
    const text = {
        see: 'I could see how many meetings we had left.',
        meet: 'She stopped for me.',
        walk: 'Soon we took the long way home together.',
        few: 'We had one meeting left.',
        kept: 'One more evening.',
        loss: 'Even the meeting I gave her ran out.',
        promise: '“Collect 35 meetings, and I’ll bring her back.”',
        objective: 'Bring her back.',
        move: 'WASD or click the path to walk',
        take: 'Go to the marked stranger · J to take',
        give: 'Go to her · K to give',
        autoTake: 'I went to borrow a meeting.',
        autoGive: 'I carried it back to her.'
    };
    
    function actor(x,y) { return {x,y,stride:0,moving:false}; }
    function walk(v,to,speed,dt) {
        const dx=to.x-v.x,dy=to.y-v.y,d=Math.hypot(dx,dy);
        const step=Math.min(d,speed*dt);
        if(d<.01)return;
        v.x+=dx/d*step;v.y+=dy/d*step;v.stride+=step*.13;v.moving=step>.02;
    }
    function bound(m,p) {
        return {x:NL.clamp(p.x,m.e.x-235,m.e.x+235),y:NL.clamp(p.y,m.e.y-65,m.e.y+78)};
    }
    function beside(v,dx,dy=0){return {x:v.x+dx,y:v.y+dy};}
    function start(g) {
        const e=NL.environment(g.c),p=actor(e.x-127,e.y+29);
        const m=g.meetingScene={e,p,her:actor(e.x+33,e.y-8),donor:actor(e.x+177,e.y+20),
            time:0,flow:0,met:false,taken:false,given:false,lastWalk:-10,destination:null,
            economy:{c:g.c,player:p,nextOpportunityId:1,collectedIds:new Set(),completedEndings:new Set(),lastMilestone:0,assistance:{granted:0}}};
        p.heldEncounters=0;m.her.encountersLeft=5;m.donor.encountersLeft=3;
        g.scene='first-meeting';g.input.releaseAll();g.syncUI();g.canvas.focus();
        caption(g,text.see,text.move);
    }
    function caption(g,line,hint){
        const m=g.meetingScene,keeper=line===text.promise;
        g.ui['meeting-hint'].textContent=keeper?'':hint;
        if(!line || line===m.spoken)return;
        m.spoken=line;
        g.dialogue.open({name:keeper?'The Keeper':'Narrator', words:line,
            portrait:keeper?'assets/SVG/keeper/friendly.svg':null,
            done: keeper ? () => {
                if (!g.world?.developmentUsed || g.keeperStory?.collectionEncounter === 'keeper')
                    g.collection.unlock(['keeper'], true);
            } : undefined
        });
    }
    function movePlayer(g,m,dt) {
        const x=g.input.x,y=g.input.y,n=Math.hypot(x,y);
        if(n){
            m.destination=null;
            walk(m.p,bound(m,beside(m.p,x/n*160*dt,y/n*160*dt)),160,dt);
        } else if(m.destination) {
            walk(m.p,m.destination,160,dt);
            if(NL.distance(m.p,m.destination)<1)m.destination=null;
        }
        if(m.p.moving)m.lastWalk=m.time;
    }
    function exchange(m,giving,assisted) {
        const target=giving?m.her:m.donor,p=m.p;
        if(NL.distance(target,p)>m.economy.c.INTERACTION_RADIUS || (giving?!m.taken||m.given:m.taken))return;
        if(giving){
            NL.giveOpportunity(m.economy,target);
            p.heldEncounters--;target.encountersLeft++;m.given=true;
            m.destination=null;
            m.eveningWalk=bound(m,beside(p,p.x>m.e.x?-158:158,27));
        }else{
            NL.collectOpportunity(m.economy,target);
            p.heldEncounters++;target.encountersLeft--;m.taken=true;
        }
        m.arc={at:m.time,from:giving?p:target,to:giving?target:p,assisted};
    }
    function update(g,dt) {
        const m=g.meetingScene,p=m.p,her=m.her,e=m.e;
        m.time+=dt;const t=m.time;
        m.flow+=dt*(t<15?1:t<20?.22:.72);
        for(const v of [p,her,m.donor])v.moving=false;
        let line=text.see,hint='';
        if(t<9)movePlayer(g,m,dt);
        if(!m.met){
            hint=text.move;
            if(t<1.6 && NL.distance(p,her)>84)walk(her,beside(her,-50,10),24,dt);
            else walk(her,beside(p,27,-4),t>2.4?260:80,dt);
            if(!p.moving && t-m.lastWalk>.45)walk(p,beside(her,-24,5),68,dt);
            if(NL.distance(p,her)<40){m.met=true;m.metAt=t;}
        } else if(t<9){
            line=t<2.55?text.see:t<Math.max(3.85,m.metAt+.8)?text.meet:text.walk;
            if(t<3.85)hint=text.move;
            const lead=t>6.7;
            const place={x:e.x+(lead?48:115),y:e.y+(lead?38:-31)};
            if(t-m.metAt>.45 && !p.moving && t-m.lastWalk>1.0 && (t<4.8||t>5.65))walk(p,place,62,dt);
            const ahead=bound(m,beside(p,lead?-38:28,lead?-9:4));
            if(p.moving || lead || NL.distance(her,ahead)>36)walk(her,ahead,145,dt);
            if(t>4.2)her.encountersLeft=t<6?4:t<7.8?3:2;
            if(t>6.2)walk(m.donor,bound(m,beside(p,-52,8)),150,dt);
        } else if(t<15 && m.given){
            line=text.kept;movePlayer(g,m,dt);
            if(!p.moving && t-m.lastWalk>.55)walk(p,m.eveningWalk,40,dt);
            walk(her,bound(m,beside(p,25,-4)),96,dt);
            walk(m.donor,{x:e.x-e.rx*.82,y:e.y+70},68,dt);
            if(m.arc.assisted && t-m.arc.at<.8)hint=text.autoGive;
        } else if(t<15){
            if(!m.practice){
                m.practice=true;her.encountersLeft=1;
                m.donorSpot=bound(m,beside(p,-52,8));
                m.herSpot=bound(m,beside(p,42,-8));
            }
            walk(m.donor,m.donorSpot,160,dt);walk(her,m.herSpot,135,dt);
            const giving=m.taken,target=giving?her:m.donor;
            const assist=!m.given && t>=(giving?13.4:11.15);
            if(assist){
                // Move into real interaction range before performing exactly the same transfer.
                const left=Math.max(.12,(giving?14.65:12.45)-t);
                walk(p,target,Math.max(145,NL.distance(p,target)/left),dt);
            }else movePlayer(g,m,dt);
            for(const action of g.input.actions){
                if(action==='take')exchange(m,false,false);
                if(action==='give' && t-(m.arc?.at??0)>.25)exchange(m,true,false);
            }
            if(assist && (!m.arc || t-m.arc.at>.4))exchange(m,giving,true);
            line=m.given?text.kept:text.few;
            hint=m.given?'':assist?(giving?text.autoGive:text.autoTake):m.taken?text.give:text.take;
            if(m.arc?.assisted && t-m.arc.at<.8)hint=m.given?text.autoGive:text.autoTake;
        } else if(t<20){
            walk(m.donor,{x:e.x-e.rx*.82,y:e.y+70},68,dt);
            her.encountersLeft=t<16.1?2:t<17.15?1:0;
            if(t<17.15)walk(her,beside(her,30,-12),27,dt);
            if(t>16.65 && t<17.95)walk(p,beside(her,-24,10),73,dt);
            line=t<18.85?text.loss:'';
        } else {
            line=t<22.25?'':text.promise;
            hint=t>=20.7?'THE KEEPER':'';
        }
        if(t>=26){
            g.meetingScene=null;g.input.releaseAll();
            if(g.keeperStory){g.keeperStory.enter('assistance');return;}
            g.beginWorld(true);
            Object.assign(g.world.player,{x:p.x,y:p.y});
            g.world.openingFade=false;g.world.reunionCueUntil=g.world.time+3.2;
            return;
        }
        caption(g,line,hint);
    }
    function draw(g,ctx) {
        const m=g.meetingScene,{e,p,her,donor,time:t}=m;
        NL.drawBackground(ctx,g.c);
        ctx.save();
        const dusk=NL.smooth((t-4)/11)*(1-NL.smooth((t-20)/6));
        ctx.save();ctx.setTransform(1,0,0,1,0,0);
        ctx.fillStyle='rgba(98,80,74,'+(dusk*.13)+')';ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore();
        function person(v,count,kind,opacity=1,focus=false){
            if(opacity<=0)return;
            ctx.save();ctx.globalAlpha=opacity;ctx.translate(v.x,v.y);
            if(focus || kind==='player'){
                ctx.strokeStyle=focus?'#af8840':'#708f80';ctx.lineWidth=1.5;
                ctx.beginPath();ctx.ellipse(0,1,focus?17:13,5,0,0,Math.PI*2);ctx.stroke();
            }
            const moving=v.moving&&!g.reducedMotion;
            const lift=moving?Math.abs(Math.sin(v.stride))*1.8:0;
            ctx.translate(0,-lift);ctx.save();
            if(moving)ctx.rotate(Math.sin(v.stride)*.048);
            if(kind==='player')ctx.filter='brightness(.22)';
            if(kind==='scarf')ctx.filter='sepia(.95) saturate(1.9) brightness(1.45)';
            if(kind==='scarf'||kind==='player')ctx.scale(1.16,1.16);
            ctx.drawImage(NL.guideFigure,-13,-42,26,43);ctx.filter='none';
            if(kind==='scarf'){
                ctx.fillStyle='#b18648';ctx.fillRect(-4,-26,9,3);
                ctx.beginPath();ctx.moveTo(2,-24);ctx.lineTo(8,-16);ctx.lineTo(4,-15);ctx.lineTo(0,-24);ctx.fill();
            }
            ctx.restore();
            if(count!=null){
                ctx.textAlign='center';ctx.font='16px Georgia';ctx.fillStyle=kind==='scarf'?'#92692f':g.c.PALETTE.ink;
                NL.drawLabel(ctx,count,0,-44);
            }
            ctx.restore();
        }
        if(NL.guideFigure.naturalWidth){
            const crowdOpacity=.66-.41*NL.smooth((t-14)/3)+.29*NL.smooth((t-20)/5);
            for(let i=0;i<14;i++){
                const u=(m.flow/(11+i%5)+i*.187)%1;
                const a=i*Math.PI/2+Math.sin(i*3.4)*.52,b=a+Math.PI+.7*Math.sin(i+1);
                const x=e.x+e.rx*.97*NL.lerp(Math.cos(a),Math.cos(b),u);
                const y=e.y+e.ry*.92*NL.lerp(Math.sin(a),Math.sin(b),u);
                person({x,y,stride:m.flow*5+i,moving:true},t>.4+i*.06?1+i%4:null,'crowd',
                    crowdOpacity*Math.min(1,u*16,(1-u)*16)*NL.clamp(Math.min(Math.hypot(x-p.x,y-p.y),Math.hypot(x-her.x,y-her.y))/65,.22,1));
            }
            person(donor,donor.encountersLeft,'crowd',.82,t>=9&&t<15&&!m.taken);
            person(her,her.encountersLeft,'scarf',1-NL.smooth((t-17.45)/1.05),t>=9&&t<15&&m.taken&&!m.given);
            person(p,p.heldEncounters||null,'player');
        }
        if(t>=20){
            const q=NL.smooth((t-20)/2.25),keeper=g.ui['opening-keeper'];
            const depart=NL.smooth((t-24.6)/1.75);
            const x=NL.lerp(NL.lerp(e.x+e.rx+50,p.x+73,q),e.x-e.rx*.91,depart),y=NL.lerp(NL.lerp(e.y-35,p.y-4,q),e.y+e.ry*.76,depart);
            const width=72,height=94.5;
            if(keeper.naturalWidth)ctx.drawImage(keeper,x-width/2,y+1-height,width,height);
        }
        if(m.arc && t-m.arc.at<.82){
            const {from,to}=m.arc,q=NL.clamp((t-m.arc.at)/.82,0,1);
            ctx.textAlign='center';ctx.font='bold 18px Georgia';ctx.fillStyle='#92692f';
            NL.drawLabel(ctx,'+1',NL.lerp(from.x,to.x,q),NL.lerp(from.y,to.y,q)-29-29*Math.sin(Math.PI*q));
        }
        ctx.restore();
    }
    Object.assign(NL,{startMeeting:start,updateMeeting:update,drawMeeting:draw,meetingDestination:bound,meetingObjective:text.objective});
})(globalThis.NumberLeft);
