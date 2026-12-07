// Script time pauses for reading and practice. Ambient motion uses the foreground frame delta.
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
        objective: 'Bring her back.'
    };
    const lessons = {
        move: {number:1,title:'Move',goal:'Use WASD or click the highlighted area to reach it.'},
        take: {number:2,title:'Take',goal:'Approach the highlighted stranger and press J to take one meeting.'},
        give: {number:3,title:'Give',goal:'Approach her and press K to give the meeting.'}
    };

    function actor(x,y) {return {x,y,stride:0,moving:false};}
    function walk(v,to,speed,dt) {
        const dx=to.x-v.x,dy=to.y-v.y,d=Math.hypot(dx,dy);
        if(d<.01)return;
        const step=Math.min(d,speed*dt);
        v.x+=dx/d*step;
        v.y+=dy/d*step;
        v.stride+=step*.13;
        v.moving=step>.02;
    }
    function bound(m,p) {
        return {x:NL.clamp(p.x,m.e.x-235,m.e.x+235),y:NL.clamp(p.y,m.e.y-65,m.e.y+78)};
    }
    function beside(v,dx,dy=0){return {x:v.x+dx,y:v.y+dy};}
    function start(g) {
        const e=NL.environment(g.c),p=actor(e.x-177,e.y+29);
        g.meetingScene={e,p,her:actor(e.x+33,e.y-8),donor:actor(e.x+177,e.y+20),
            time:0,flow:0,met:false,taken:false,given:false,destination:null,
            economy:{c:g.c,player:p,nextOpportunityId:1,collectedIds:new Set(),completedEndings:new Set(),lastMilestone:0,assistance:{granted:0}}};
        p.heldEncounters=0;
        g.meetingScene.her.encountersLeft=5;
        g.meetingScene.donor.encountersLeft=3;
        g.scene='first-meeting';
        g.ui['meeting-tutorial'].hidden=true;
        g.input.releaseAll();
        g.syncUI();
        caption(g,text.see,()=>enterLesson(g,'move'));
    }
    function caption(g,line,done){
        const m=g.meetingScene,keeper=line===text.promise;
        if(!line || line===m.spoken)return;
        m.spoken=line;
        g.dialogue.open({name:keeper?'The Keeper':NL.protagonistIdentity(), words:line,
            portrait:keeper?'assets/SVG/keeper/friendly.svg':null, done
        });
    }
    function enterLesson(g,type){
        const m=g.meetingScene, ui=g.ui, lesson=lessons[type];
        const target=type==='move'?{x:m.e.x-80,y:m.e.y+15}:type==='take'?m.donor:m.her;
        m.lesson={type,target,completedAt:null};
        m.destination=null;
        g.input.releaseAll();
        const panel=ui['meeting-tutorial'];
        panel.dataset.lesson=type;
        ui['meeting-step'].textContent=lesson.number+' / 3';
        ui['meeting-action'].textContent=lesson.title;
        ui['meeting-goal'].textContent=lesson.goal;
        ui['meeting-move-keys'].hidden=type!=='move';
        ui['meeting-transfer-key'].hidden=type==='move';
        ui['meeting-transfer-key'].textContent=type==='take'?'J':'K';
        panel.hidden=false;
        g.canvas.focus({preventScroll:true});
    }
    function movePlayer(g,m,dt) {
        const p=m.p,x=g.input.x,y=g.input.y,n=Math.hypot(x,y);
        let destination=m.destination;
        if(n){
            m.destination=null;
            destination=bound(m,beside(p,x/n*160*dt,y/n*160*dt));
        }
        if(!destination)return;
        walk(p,destination,160,dt);
        if(NL.distance(p,destination)<1)m.destination=null;
        if(m.lesson.type==='move')return;
        const target=m.lesson.target;
        const dx=p.x-target.x,dy=p.y-target.y,distance=Math.hypot(dx,dy);
        if(distance<23){
            const angle=distance?Math.atan2(dy,dx):(target.x>m.e.x?Math.PI:0);
            Object.assign(p,bound(m,beside(target,23*Math.cos(angle),23*Math.sin(angle))));
            m.destination=null;
        }
    }
    function exchange(m,giving) {
        const target=giving?m.her:m.donor,p=m.p;
        if(NL.distance(target,p)>m.economy.c.INTERACTION_RADIUS || (giving?!m.taken||m.given:m.taken))return false;
        const previous=target.encountersLeft;
        if(giving){
            NL.giveOpportunity(m.economy,target);
            p.heldEncounters--;target.encountersLeft++;m.given=true;
            m.eveningWalk=bound(m,beside(p,p.x>m.e.x?-158:158,27));
        }else{
            NL.collectOpportunity(m.economy,target);
            p.heldEncounters++;target.encountersLeft--;m.taken=true;
        }
        m.arc={at:m.flow,from:giving?{...p}:{...target},to:giving?{...target}:{...p},
            target,previous,giving};
        return true;
    }
    function updateLesson(g,m,dt){
        const lesson=m.lesson;
        m.p.moving=false;
        if(lesson.completedAt!==null){
            if(m.flow-lesson.completedAt<.8)return;
            if(lesson.type==='take')enterLesson(g,'give');
            else {
                m.lesson=null;
                g.ui['meeting-tutorial'].hidden=true;
                if(lesson.type==='give')caption(g,text.kept);
            }
            return;
        }
        movePlayer(g,m,dt);
        const complete=lesson.type==='move'?NL.distance(m.p,lesson.target)<19:
            g.input.actions.includes(lesson.type) && exchange(m,lesson.type==='give');
        if(complete){
            lesson.completedAt=m.flow;
            m.destination=null;
            g.input.releaseAll();
        }
    }
    function animate(g,dt) {
        const m=g.meetingScene;
        m.flow+=dt*(m.time<15?1:m.time<20?.22:.72);
    }
    function update(g,dt) {
        const m=g.meetingScene,p=m.p,her=m.her,e=m.e;
        animate(g,dt);
        if(m.lesson){updateLesson(g,m,dt);return;}
        const previous=m.time;
        m.time+=dt;const t=m.time;
        for(const v of [p,her,m.donor])v.moving=false;
        let line=m.spoken;
        if(!m.met){
            if(t<1.6 && NL.distance(p,her)>84)walk(her,beside(her,-50,10),24,dt);
            else walk(her,beside(p,27,-4),t>2.4?260:80,dt);
            walk(p,beside(her,-24,5),68,dt);
            if(NL.distance(p,her)<40){m.met=true;m.metAt=t;}
        } else if(t<9){
            line=t<2.55?text.see:t<Math.max(3.85,m.metAt+.8)?text.meet:text.walk;
            const lead=t>6.7;
            const place={x:e.x+(lead?48:115),y:e.y+(lead?38:-31)};
            if(t-m.metAt>.45 && (t<4.8||t>5.65))walk(p,place,62,dt);
            const ahead=bound(m,beside(p,lead?-38:28,lead?-9:4));
            if(p.moving || lead || NL.distance(her,ahead)>36)walk(her,ahead,145,dt);
            if(t>4.2)her.encountersLeft=t<6?4:t<7.8?3:2;
            if(t>6.2)walk(m.donor,bound(m,beside(p,-99,6)),150,dt);
        } else if(previous<9){
            m.time=9;her.encountersLeft=1;
            caption(g,text.few,()=>enterLesson(g,'take'));
            return;
        } else if(t<15){
            walk(p,m.eveningWalk,40,dt);
            walk(her,bound(m,beside(p,25,-4)),96,dt);
            walk(m.donor,{x:e.x-e.rx*.82,y:e.y+70},68,dt);
        } else if(t<20){
            walk(m.donor,{x:e.x-e.rx*.82,y:e.y+70},68,dt);
            her.encountersLeft=t<16.1?2:t<17.15?1:0;
            if(t<17.15)walk(her,beside(her,30,-12),27,dt);
            if(t>16.65 && t<17.95)walk(p,beside(her,-24,10),73,dt);
            if(t<18.85)line=text.loss;
        } else if(t>=22.25){
            line=text.promise;
        }
        if(t>=26){
            g.meetingScene=null;
            g.input.releaseAll();
            if(g.keeperStory)g.keeperStory.enter('assistance');
            else {
                g.beginWorld(true);
                Object.assign(g.world.player,{x:p.x,y:p.y});
                g.world.openingFade=false;
                g.scene='world-guide';
            }
            g.showPanel('instructions');
            return;
        }
        caption(g,line,line===text.promise?()=>{
            if(!g.world?.developmentUsed || g.keeperStory?.collectionEncounter==='keeper')
                g.collection.unlock(['keeper'],true);
        }:undefined);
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
            const moving=v.moving&&!g.reducedMotion&&(!g.dialogue.line||v.ambient);
            const lift=moving?Math.abs(Math.sin(v.stride))*1.8:0;
            ctx.translate(0,-lift);ctx.save();
            if(!moving && !g.reducedMotion)ctx.scale(1,1+Math.sin(m.flow*2+v.x)*.012);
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
                NL.drawLabel(ctx,count,0,kind==='player'||kind==='scarf'?-49:-44);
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
                person({x,y,stride:m.flow*5+i,moving:true,ambient:true},m.flow>.4+i*.06?1+i%4:null,'crowd',
                    crowdOpacity*Math.min(1,u*16,(1-u)*16)*NL.clamp(Math.min(Math.hypot(x-p.x,y-p.y),Math.hypot(x-her.x,y-her.y))/65,.22,1));
            }
            person(donor,donor.encountersLeft,'crowd',.82,m.lesson?.type==='take');
            person(her,her.encountersLeft,'scarf',1-NL.smooth((t-17.45)/1.05),m.lesson?.type==='give');
            person(p,p.heldEncounters||null,'player');
        }
        const lesson=m.lesson;
        if(lesson && lesson.completedAt===null){
            const target=lesson.target,distance=NL.distance(p,target);
            ctx.save();
            ctx.strokeStyle='#69866d';ctx.fillStyle='#30503d';ctx.lineWidth=2;
            ctx.setLineDash([5,5]);ctx.beginPath();
            ctx.ellipse(target.x,target.y+(lesson.type==='move'?0:-19),24,lesson.type==='move'?12:29,0,0,Math.PI*2);
            ctx.stroke();ctx.setLineDash([]);
            if(distance>42){
                const angle=Math.atan2(target.y-p.y,target.x-p.x);
                const length=Math.min(64,distance-28);
                ctx.save();ctx.translate(p.x,p.y+3);ctx.rotate(angle);
                ctx.beginPath();ctx.moveTo(17,0);ctx.lineTo(length,0);ctx.lineTo(length-7,-5);
                ctx.moveTo(length,0);ctx.lineTo(length-7,5);ctx.stroke();ctx.restore();
            }
            const label=lesson.type==='move'?'Move here':lesson.type==='take'?'J':'K';
            const y=target.y-(lesson.type==='move'?28:68);
            ctx.font='600 14px system-ui,sans-serif';ctx.textAlign='center';
            if(lesson.type!=='move'){
                ctx.fillStyle='#f4efde';ctx.beginPath();ctx.roundRect(target.x-12,y-17,24,24,4);ctx.fill();ctx.stroke();
                ctx.fillStyle='#30503d';
            }
            NL.drawLabel(ctx,label,target.x,y);
            ctx.restore();
        }
        if(t>=20){
            const q=NL.smooth((t-20)/2.25),keeper=g.ui['opening-keeper'];
            const depart=NL.smooth((t-24.6)/1.75);
            const x=NL.lerp(NL.lerp(e.x+e.rx+50,p.x+73,q),e.x-e.rx*.91,depart),y=NL.lerp(NL.lerp(e.y-35,p.y-4,q),e.y+e.ry*.76,depart);
            const width=72,height=94.5;
            if(keeper.naturalWidth)ctx.drawImage(keeper,x-width/2,y+1-height,width,height);
        }
        if(m.arc && m.flow-m.arc.at<.82){
            const {from,to,target,previous,giving}=m.arc,q=NL.clamp((m.flow-m.arc.at)/.82,0,1);
            ctx.textAlign='center';ctx.font='bold 18px Georgia';ctx.fillStyle='#92692f';
            NL.drawLabel(ctx,'+1',NL.lerp(from.x,to.x,q),NL.lerp(from.y,to.y,q)-29-29*Math.sin(Math.PI*q));
            NL.drawLabel(ctx,previous+' → '+target.encountersLeft,target.x+(giving?30:-30),target.y-68);
        }
        ctx.restore();
    }
    Object.assign(NL,{startMeeting:start,updateMeeting:update,animateMeeting:animate,drawMeeting:draw,meetingDestination:bound,meetingObjective:text.objective});
})(globalThis.NumberLeft);
