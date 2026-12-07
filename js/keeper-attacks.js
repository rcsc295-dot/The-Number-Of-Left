// The six patterns all feed the same battle clock and player collision pass.
(function (NL) {
    'use strict';
    const rates=[1.18,2.55,.50,2.05,1.12,.98];
    function fireKeeperVolley(b) {
        const f=b.field, wave=b.wave++, phase=b.stage, p=b.p;
        const pattern=phase===5?[0,2,4,1,3][wave%5]:phase;
        const y=f.screenBottom+5, ink=phase===2 || phase===5?'#e59488':b.story.world.c.CYCLE_PALETTES[phase].outline;
        function bullet(x,angle,speed,shape,r=7,curve=0){
            b.hazards.push({x,y,vx:Math.sin(angle)*speed,vy:Math.cos(angle)*speed,
                r,shape,ink,curve,age:0,owner:'keeper'});
        }
        if(pattern===0){
            const aim=Math.atan2(p.x-b.bossX,Math.max(100,p.y-y))*.37;
            for(let j=-3;j<=3;j++)bullet(b.bossX,aim+j*.245,157,'round');
        } else if(pattern===1){
            // Project the row from a rail level with the TV. Leave a two-lane gate.
            const gap=NL.clamp(p.x+Math.sin(wave*1.4)*80,f.left+35,f.right-35);
            const slots=Math.max(6,Math.ceil(f.width/66));
            for(let j=0;j<slots;j++){
                const x=f.left+f.width*(j+.5)/slots;
                if(Math.abs(x-gap)>55){
                    const origin=b.bossX+NL.clamp((x-b.bossX)*.35,-f.bossHalf,f.bossHalf);
                    bullet(origin,Math.atan2(x-origin,260),160,'diamond',7);
                }
            }
        } else if(pattern===2){
            if(wave%3===0 || !Number.isFinite(b.aim))b.aim=Math.atan2(p.x-b.bossX,Math.max(36,p.y-y));
            const aim=NL.clamp(b.aim,-1.22,1.22);
            for(const offset of [-.14,0,.14])bullet(b.bossX,aim+offset,237,'diamond',6);
        } else if(pattern===3){
            const lane=NL.clamp(p.x,b.bossX-f.bossHalf,b.bossX+f.bossHalf);
            b.beams.push({x:lane,y,age:0,warning:1.05,life:1.5,half:13});
            for(const offset of [-.60,-.31,.31,.60])bullet(b.bossX,offset,146,'round',6);
        } else {
            for(let j=-3;j<=3;j++){
                bullet(b.bossX+j*7,j*.22,165,'digit',8,(j%2===0?1:-1)*70);
            }
        }
        b.volley=rates[phase];
    }
    function updateKeeperAttacks(b,dt) {
        const f=b.field, p=b.p;
        b.volley-=dt;
        if(b.volley<=0)fireKeeperVolley(b);
        for(const h of b.hazards){
            const field=NL.companionSkills[3];
            const elapsed=b.slowField>0 && Math.hypot(h.x-p.x,h.y-p.y+12)<field.radius?dt*field.speed:dt;
            h.age+=elapsed;
            h.x+=h.vx*elapsed+(h.curve||0)*Math.sin(h.age*3)*elapsed;h.y+=h.vy*elapsed;
            if(Math.hypot(h.x-p.x,h.y-(p.y-12))<h.r+6){
                h.spent=true;
                b.hitPlayer();
                if(b.defeated)return;
            }
        }
        b.hazards=b.hazards.filter(h=>!h.spent && h.y<f.hudTop+h.r && h.x>f.left-h.r && h.x<f.right+h.r);
        for(const beam of b.beams){
            beam.age+=dt;
            if(beam.age>=beam.warning && beam.age<beam.life && p.y-12>beam.y && Math.abs(p.x-beam.x)<beam.half+6){
                b.hitPlayer(b.config.HEAVY_ENEMY_DAMAGE);
                if(b.defeated)return;
            }
        }
        b.beams=b.beams.filter(beam=>beam.age<beam.life);
    }
    function drawKeeperAttacks(ctx,b){
        for(const beam of b.beams){
            const active=beam.age>=beam.warning;
            ctx.save();ctx.strokeStyle=active?'#f4d7cf':'#dbac9f';
            if(!active)ctx.setLineDash([7,9]);
            for(const x of [beam.x-beam.half,beam.x+beam.half]){
                ctx.beginPath();ctx.moveTo(x,beam.y);ctx.lineTo(x,700);ctx.stroke();
            }
            if(active){ctx.fillStyle='#d5806ca8';ctx.fillRect(beam.x-beam.half,beam.y,2*beam.half,700-beam.y);}
            ctx.restore();
        }
        for(const h of b.hazards){
            ctx.fillStyle=h.ink;ctx.strokeStyle='#f1dcce';ctx.lineWidth=1.5;
            ctx.beginPath();
            if(h.shape==='diamond'){
                ctx.moveTo(h.x,h.y-h.r);ctx.lineTo(h.x+h.r,h.y);ctx.lineTo(h.x,h.y+h.r);ctx.lineTo(h.x-h.r,h.y);ctx.closePath();
            } else ctx.arc(h.x,h.y,h.r,0,Math.PI*2);
            ctx.fill();ctx.stroke();
            if(h.shape==='digit'){
                ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.fillStyle='#25312c';NL.drawLabel(ctx,'0',h.x,h.y+3.5);
            }
        }
    }
    Object.assign(NL,{updateKeeperAttacks,drawKeeperAttacks});
})(globalThis.NumberLeft);
