// One battlefield, one input stream. Each memory changes a rule of the same fight.
(function (NL) {
    'use strict';
    const pulseTravel = 0.34;
    const pulseTail = 0.22;

    function battlefield(width,height) {
        const scale=height*.95/700, span=width*.95/scale;
        return {scale,width:span,left:550-span/2,right:550+span/2,
            originX:width/2-550*scale,originY:height*.025,screenBottom:172,
            screenHeight:88,bossHalf:Math.min(115,span*.22),minY:36,maxY:700-Math.max(70,78/scale)-18, hudTop:700-Math.max(70,78/scale)};
    }
    class KeeperBattle {
        constructor(story,stage=0) {
            this.story=story;
            const w=story.world;
            this.p={...w.player,visual:{...w.player.visual,bodyColor:w.c.ASSIMILATION.BLACK},assimilation:0,x:550,y:602,opacity:1};
            this.cast=story.cast;
            this.bonus=new Set(story.mode==='normal'?[...w.completedEndings,...story.game.discoveredEndings]:w.completedEndings);
            this.config=w.c.COMBAT;
            this.hp=this.config.MAX_HP*(6-stage)/6;
            this.shield=this.bonus.has('family')?this.config.FAMILY_SHIELD:0;
            this.support=this.bonus.has('six-seven')?this.config.SUPPORT_COUNT:0;
            this.enhanced=this.bonus.has('time');
            this.wings=Array.from({length:this.support},(_,i)=>{
                const data=new NL.CharacterData('support-'+i,null,w.rng,w.c);
                return new NL.CharacterView(data,0,0,w.rng,w.c);
            });
            this.health=this.config.PLAYER_MAX_HP;
            this.motionTime=0;this.introduction=null;
            this.recoveryQueue=[];
            this.healingEarned=new Set();
            this.skillCooldown=Array(6).fill(0);
            this.greenRing=this.slowField=this.disruption=this.redImpact=this.shieldImpact=0;
            this.shots=[];this.fireIn=0;this.supportIn=1;this.hit=0;this.defeated=false;
            this.invulnerable=0;
            this.hazards=[];this.beams=[];
            this.fit(innerWidth,innerHeight);
            this.pulse=null;
            this.cooldown=0;
            this.startStage(stage);
        }
        fit(width,height) {
            // Isotropic logical units preserve circular hitboxes at every aspect ratio.
            this.field=battlefield(width,height);
            if(this.target)this.placeTarget();
            this.p.x=NL.clamp(this.p.x,this.field.left+12,this.field.right-12);
            this.p.y=NL.clamp(this.p.y,this.field.minY,this.field.maxY);
            if(this.destination){
                this.destination.x=NL.clamp(this.destination.x,this.field.left+12,this.field.right-12);
                this.destination.y=NL.clamp(this.destination.y,this.field.minY,this.field.maxY);
            }
        }
        get bossX(){
            const amplitude=Math.min(145,Math.max(0,this.field.width*.5-this.field.bossHalf-22));
            return 550+amplitude*Math.sin(this.motionTime);
        }
        placeTarget() {
            const index=this.stage, f=this.field;
            this.target={x:550+[-.16,.2,-.22,.24,-.14,.08][index]*Math.min(f.width,950),
                y:[505,480,410,468,519,432][index]};
        }
        startStage(i) {
            this.stage=i;this.age=0;this.volley=.42;this.wave=0;this.aim=null;
            this.pilotIn=0;this.joined=false;this.blocked=false;
            this.placeTarget();
        }
        get floor() {return this.config.MAX_HP*(5-this.stage)/6;}
        get percent() {return Math.round(1000*this.hp/this.config.MAX_HP)/10;}
        resolvePhase() {
            if(!this.joined || this.hp>this.floor)return false;
            if(this.stage===5){
                this.beams.length=this.hazards.length=this.shots.length=0;
                this.recoveryQueue.length=0;
                this.pulse=null;
                this.story.enter('victory');
            } else this.startStage(this.stage+1);
            return true;
        }
        hitKeeper(damage,playerAttack) {
            if(this.defeated || this.introduction!==null)return false;
            // At Pink, the final point belongs to the player's shot or pulse.
            const floor=this.stage===5 && (!this.joined || !playerAttack)?1:this.floor;
            const previous=this.hp;
            const vulnerability=this.disruption>0?NL.companionSkills[4].multiplier:1;
            this.hp=Math.max(floor,this.hp-damage*vulnerability);
            if(this.hp<previous)this.hit=.18;
            this.blocked=!this.joined && this.hp===floor;
            return this.resolvePhase();
        }
        setHealth(value) {
            this.health=value<1e-8?0:NL.clamp(value,0,this.config.PLAYER_MAX_HP);
            if(this.health===0){
                this.defeated=true;
                this.recoveryQueue.length=this.beams.length=this.hazards.length=this.shots.length=0;
                this.pulse=null;
                this.destination=null;
                this.p.moving=false;
                const game=this.story.game;
                game.input.releaseAll();
                this.story.paused=false;
                if(game.panel){game.panel=null;game.syncUI();}
            }
        }
        hitPlayer(damage=this.config.STANDARD_ENEMY_DAMAGE) {
            if(this.defeated || this.introduction!==null || this.invulnerable>0)return;
            this.invulnerable=this.config.HIT_GRACE;
            if(this.shield){this.shield--;this.shieldImpact=.5;}
            else this.setHealth(this.health-damage);
        }
        recruit(introduce=false) {
            if(this.defeated || this.joined)return false;
            this.joined=true;this.blocked=false;
            if(this.stage===1 || this.stage===5)
                this.hazards=this.hazards.filter(h=>Math.hypot(h.x-this.p.x,h.y-this.p.y)>88);
            if(!this.healingEarned.has(this.stage)){
                this.healingEarned.add(this.stage);
                this.recoveryQueue.push({stage:this.stage,remaining:this.config.COMPANION_HEAL_SECONDS});
            }
            if(introduce){
                this.introduction=this.stage;
                this.destination=null;
                const g=this.story.game, skill=NL.companionSkills[this.stage], palette=g.c.CYCLE_PALETTES[this.stage];
                const type = 'memory-' + palette.name.toLowerCase();
                if ((this.story.mode === 'normal' && !this.story.world.developmentUsed) ||
                    this.story.collectionEncounter === type) g.collection.unlock([type], true);
                g.input.releaseAll();
                const ui=g.ui, card=ui['connection-card'];
                card.style.setProperty('--voice',palette.outline);
                ui['connection-identity'].textContent=palette.name+' · '+NL.memories[this.stage][0];
                ui['connection-name'].textContent=skill.name;
                const portrait = ui['connection-portrait'];
                const ctx = portrait.getContext('2d');
                ctx.clearRect(0,0,portrait.width,portrait.height);
                ctx.drawImage(NL.memoryPoses[this.stage],0,0);
                ui['connection-icon'].innerHTML=NL.skillMark(skill,'reading-skill');
                ui['connection-effect'].textContent=skill.description;
                card.showModal();
                return true;
            }
            return this.resolvePhase();
        }
        advanceIntroduction() {
            if (this.introduction === null || this.story.phase !== 'battle') return;
            const game = this.story.game;
            this.introduction = null;
            game.ui['connection-card'].close();
            game.input.releaseAll();
            game.canvas.focus({preventScroll:true});
            this.resolvePhase();
        }
        launchPulse() {
            const rules = this.config, field = this.field, player = this.p;
            const radius = this.enhanced ? rules.PULSE_RADIUS : rules.BASE_PULSE_RADIUS;
            this.cooldown = this.enhanced ? rules.PULSE_SECONDS : rules.BASE_PULSE_SECONDS;
            this.hazards = this.hazards.filter(round => Math.hypot(round.x-player.x,round.y-player.y)>radius);

            const bossX = this.bossX;
            const aligned = player.y > field.screenBottom && Math.abs(player.x-bossX) <= field.bossHalf;
            const origins = [{x:player.x, y:player.y-20, colour:'#f3edd8'}];
            const palettes = this.story.world.c.CYCLE_PALETTES;
            for (let i=0; i<this.stage+Number(this.joined); i++) {
                const angle=i*Math.PI/3;
                origins.push({x:player.x+Math.cos(angle)*38, y:player.y+Math.sin(angle)*24-18,
                    colour:palettes[i].outline});
            }
            this.pulse = {
                age:0, origins, x:bossX, y:field.screenBottom-3,
                damage:aligned?(this.enhanced?rules.PULSE_DAMAGE:rules.BASE_PULSE_DAMAGE):0,
                settled:false
            };
        }
        advancePulse(dt) {
            const pulse = this.pulse;
            if (!pulse) return false;
            pulse.age += dt;
            if (!pulse.settled && pulse.age >= pulseTravel) {
                pulse.settled = true;
                if (pulse.damage && this.hitKeeper(pulse.damage,true)) return true;
            }
            if (pulse.age >= pulseTravel + pulseTail) this.pulse = null;
            return false;
        }
        drawPulse(ctx) {
            const pulse = this.pulse;
            if (!pulse) return;
            ctx.save();
            ctx.lineCap = 'round';
            for (const origin of pulse.origins) {
                const length = Math.hypot(pulse.x-origin.x,pulse.y-origin.y);
                if (length < 1) continue;
                for (let i=0; i<3; i++) {
                    const t = (pulse.age-i*.065)/pulseTravel;
                    const reach = pulse.damage ? 1 : .84;
                    if (t <= 0 || t > reach+.09) continue;
                    const head = Math.min(t,reach);
                    const tail = Math.max(0, head-32/length);
                    ctx.globalAlpha = Math.min(1,(reach+.09-t)/.09);
                    ctx.shadowColor = ctx.strokeStyle = origin.colour;
                    ctx.shadowBlur = 7;
                    ctx.lineWidth = 2.8;
                    ctx.beginPath();
                    ctx.moveTo(NL.lerp(origin.x,pulse.x,tail),NL.lerp(origin.y,pulse.y,tail));
                    ctx.lineTo(NL.lerp(origin.x,pulse.x,head),NL.lerp(origin.y,pulse.y,head));
                    ctx.stroke();
                }
            }
            if (pulse.settled && pulse.damage) {
                const age = (pulse.age-pulseTravel)/pulseTail;
                ctx.shadowBlur = 0;
                ctx.globalAlpha = Math.max(0,1-age);
                for (let i=0; i<8; i++) {
                    const a = i*Math.PI/4, dx = Math.cos(a), dy = Math.sin(a);
                    const inner = 5+age*15, outer = inner+10;
                    ctx.strokeStyle = pulse.origins[i%pulse.origins.length].colour;
                    ctx.lineWidth = 2;
                    ctx.beginPath();ctx.moveTo(pulse.x+dx*inner,pulse.y+dy*inner);
                    ctx.lineTo(pulse.x+dx*outer,pulse.y+dy*outer);ctx.stroke();
                }
            }
            ctx.restore();
        }
        update(dt,input,automatic) {
            const p=this.p, i=this.stage,f=this.field,fireLine=f.screenBottom;
            if(this.defeated || this.introduction!==null)return;
            // Carry a partial frame into the next earned recovery at the same rate.
            let healingTime=dt;
            while(healingTime>0 && this.recoveryQueue.length){
                const effect=this.recoveryQueue[0];
                const elapsed=Math.min(effect.remaining,healingTime);
                const total=this.config.PLAYER_MAX_HP*this.config.COMPANION_HEAL_PERCENT/100;
                this.health=Math.min(this.config.PLAYER_MAX_HP,this.health+total*elapsed/this.config.COMPANION_HEAL_SECONDS);
                effect.remaining-=elapsed;
                healingTime-=elapsed;
                if(effect.remaining<1e-9)this.recoveryQueue.shift();
            }
            this.motionTime+=dt*(.37+this.stage*.048);
            this.age+=dt;
            this.hit=Math.max(0,this.hit-dt);
            this.fireIn-=dt;this.supportIn-=dt;
            this.invulnerable=Math.max(0,this.invulnerable-dt);
            this.cooldown=Math.max(0,this.cooldown-dt);
            let x=input.x,y=input.y;
            if(automatic) {
                this.pilotIn-=dt;
                if(this.pilotIn<=0){
                    // Commit to each dodge for a short beat so the pilot can actually leave a lane.
                    const goal=this.joined?{x:this.bossX,y:555}:this.target;
                    let best=Infinity;
                    for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
                        const norm=Math.hypot(dx,dy)||1;
                        let risk=0,px,py;
                        for(let sample=1;sample<=9;sample++){
                            const t=sample*.09, travel=Math.min(t,.32)*205/norm;
                            px=NL.clamp(p.x+dx*travel,f.left+12,f.right-12);
                            py=NL.clamp(p.y+dy*travel,f.minY,f.maxY);
                            for(const h of this.hazards){
                                const curve=h.curve/3*(Math.cos(h.age*3)-Math.cos((h.age+t)*3));
                                const gap=Math.hypot(px-h.x-h.vx*t-curve,py-12-h.y-h.vy*t);
                                risk+=Math.max(0,34-gap)*2.1*(1-t*.65);
                            }
                        }
                        for(const beam of this.beams){
                            if(beam.age>.25 && py>beam.y)risk+=Math.max(0,47-Math.abs(px-beam.x))*7;
                        }
                        const cost=risk+Math.hypot(px-goal.x,(py-goal.y)*.65)*(this.joined?.12:1);
                        if(cost<best){best=cost;this.pilotX=dx;this.pilotY=dy;}
                    }
                    this.pilotIn=.30;
                }
                x=this.pilotX;y=this.pilotY;
            }
            if (x || y) this.destination=null;
            if (this.destination) {
                x=this.destination.x-p.x; y=this.destination.y-p.y;
                if (Math.hypot(x,y)<4) {this.destination=null;x=y=0;}
            }
            const length=Math.hypot(x,y);
            p.moving=length>0;
            this.trailX=length?x/length:0;this.trailY=length?y/length:0;
            if (length) {const travel=this.destination?Math.min(length,205*dt):205*dt;p.x+=x/length*travel;p.y+=y/length*travel;p.step+=dt*11;}
            if (i===3 && !this.joined) p.x+=Math.sin(this.age*1.5)*35*dt;
            p.x=NL.clamp(p.x,f.left+12,f.right-12);p.y=NL.clamp(p.y,f.minY,f.maxY);
            this.greenRing=Math.max(0,this.greenRing-dt);
            this.slowField=Math.max(0,this.slowField-dt);
            this.disruption=Math.max(0,this.disruption-dt);
            this.redImpact=Math.max(0,this.redImpact-dt);
            this.shieldImpact=Math.max(0,this.shieldImpact-dt);
            NL.updateCompanions(this,dt);
            NL.updateKeeperAttacks(this,dt);
            if(this.defeated)return;
            if (!this.joined &&
                Math.hypot(p.x-this.target.x,p.y-this.target.y)<55) {
                if(this.recruit(true))return;
            }
            if(this.advancePulse(dt))return;
            if(this.cooldown<=0 && (automatic || input.actions.includes('pulse') || input.keys.has('Space')))this.launchPulse();
            if(this.fireIn<=0){
                this.fireIn=this.config.FIRE_SECONDS;
                this.shots.push({x:p.x,y:p.y-27,vx:0,vy:-430,player:true,owner:'player',colour:'#edf1df'});
            }
            // Support bolts originate at the same formation positions used by the renderer.
            if(this.supportIn<=0 && this.support){
                this.supportIn=this.config.ALLY_SECONDS;
                for(let j=0;j<this.support;j++){
                    const x=p.x+(j?57:-57), y=p.y-8;
                    if(y>fireLine)this.shots.push({x,y,vx:(this.bossX-x)*285/(y-fireLine),vy:-285,owner:'support',colour:'#cad2bf'});
                }
            }
            for(const shot of this.shots){
                const from=shot.y;
                shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;
                if(from>=fireLine-f.screenHeight && shot.y<=fireLine && Math.abs(shot.x-this.bossX)<=f.bossHalf){
                    shot.spent=true;
                    const unity=this.stage===5 && this.joined && shot.owner==='companion'?NL.companionSkills[5].multiplier:1;
                    if(shot.kind==='power')this.redImpact=.22;
                    this.hitKeeper((shot.damage ?? (shot.player?this.config.PLAYER_DAMAGE:this.config.ALLY_DAMAGE))*unity,shot.player);
                    if(this.story.phase!=='battle')return;
                }
            }
            this.shots=this.shots.filter(shot=>!shot.spent && shot.y>0 && shot.x>=f.left && shot.x<=f.right);

        }
        draw(ctx) {
            const s=this.story, c=s.world.c,i=this.stage,p=this.p, hue=c.CYCLE_PALETTES[i].body;
            const f=this.field,fireLine=f.screenBottom,light=c.CYCLE_PALETTES[i].outline;
            ctx.fillStyle=c.PALETTE.paper;ctx.fillRect(f.left-f.width,-200,3*f.width,1100);
            ctx.fillStyle='#303a35';ctx.fillRect(f.left,0,f.width,700);
            ctx.save();ctx.beginPath();ctx.rect(f.left,0,f.width,700);ctx.clip();
            // Use the existing fracture exports at the edges; the centre stays clear for projectiles.
            for(let j=0;j<=i;j++){
                const side=j%2?1:-1, x=side<0?f.left:f.right;
                ctx.save();ctx.translate(x,82+(j%3)*172);ctx.scale(-side,1);
                ctx.globalAlpha=.36+i*.035;const image=NL.battleFractures[j],width=Math.min(f.width*.16,160);
                ctx.drawImage(image,-16,0,width,width*image.height/image.width);ctx.restore();
            }
            ctx.strokeStyle=light;ctx.globalAlpha=.42;ctx.lineWidth=1;
            ctx.strokeRect(f.left+.5,.5,f.width-1,699);
            ctx.beginPath();ctx.moveTo(f.left+14,f.hudTop);ctx.lineTo(f.right-14,f.hudTop);ctx.stroke();
            ctx.globalAlpha=1;
            const recovery=this.recoveryQueue[0];
            if(recovery){
                const breath=s.game.reducedMotion?0:Math.sin(recovery.remaining*4);
                ctx.save();ctx.globalAlpha=.72;ctx.lineWidth=1.7;
                ctx.strokeStyle=c.CYCLE_PALETTES[recovery.stage].outline;
                ctx.beginPath();ctx.ellipse(p.x,p.y-11,19+breath*2,23+breath*2,0,0,Math.PI*2);ctx.stroke();ctx.restore();
            }
            if(this.slowField || this.greenRing){
                ctx.save();
                if(this.slowField){
                    ctx.fillStyle='#82bcea18';ctx.strokeStyle='#83badd80';ctx.setLineDash([5,8]);
                    ctx.beginPath();ctx.arc(p.x,p.y-12,NL.companionSkills[3].radius,0,Math.PI*2);ctx.fill();ctx.stroke();
                }
                if(this.greenRing){
                    ctx.setLineDash([]);ctx.strokeStyle='#acdfb0';ctx.globalAlpha=this.greenRing/.45;
                    ctx.beginPath();ctx.arc(p.x,p.y-12,12+(1-this.greenRing/.45)*66,0,Math.PI*2);ctx.stroke();
                }
                ctx.restore();
            }
            ctx.save();ctx.beginPath();ctx.rect(f.left,0,f.width,f.hudTop);ctx.clip();
            NL.drawKeeperAttacks(ctx,this);ctx.restore();
            for(const shot of this.shots){
                ctx.strokeStyle=shot.colour;ctx.lineWidth=shot.kind==='power'?6:shot.kind==='rapid'?1.4:shot.player?3.1:2.2;
                ctx.beginPath();ctx.moveTo(shot.x,shot.y);ctx.lineTo(shot.x-shot.vx*.04,shot.y+(shot.player?19:14));ctx.stroke();
            }
            if(this.blocked){
                ctx.strokeStyle=hue;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(this.bossX-f.bossHalf,fireLine+3);ctx.lineTo(this.bossX+f.bossHalf,fireLine+3);ctx.stroke();
            }
            this.drawPulse(ctx);
            const total=i+Number(this.joined);
            for (let j=0;j<Math.min(6,i+1);j++) {
                const v=this.cast[j], joined=j<total;
                const angle=j*Math.PI/3;
                v.x=joined?p.x+Math.cos(angle)*38:this.target.x;
                v.y=joined?p.y+Math.sin(angle)*24:this.target.y;
                v.visual.bodyColor=c.CYCLE_PALETTES[j].body;
                v.opacity=1;
                v.visual.scale=1.1;

                NL.drawCharacter(ctx,v,c,s.game.reducedMotion,null);
                if(!joined){
                    ctx.save();
                    ctx.strokeStyle=light;ctx.lineWidth=1.5;ctx.beginPath();
                    ctx.ellipse(v.x,v.y-13,21,30,0,0,Math.PI*2);ctx.stroke();
                    ctx.fillStyle='#eee9da';ctx.textAlign='center';ctx.font='bold 13px Arial';
                    NL.drawLabel(ctx,'CONNECT',v.x,v.y-47);ctx.restore();
                }
            }
            ctx.fillStyle=this.invulnerable>0?'#e7b8a2':'#c2ccba';
            ctx.beginPath();ctx.ellipse(p.x,p.y-12,14,20,0,0,Math.PI*2);ctx.fill();
            p.opacity=this.invulnerable>0.2 ? 0.77 : 1;
            NL.drawCharacter(ctx,p,c,s.game.reducedMotion,null);
            if(this.shieldImpact || this.shield){
                ctx.save();ctx.strokeStyle=this.shieldImpact?'#f2f9ff':'#99d5ef';ctx.lineWidth=this.shieldImpact?3:1.7;
                if(!this.shield)ctx.setLineDash([6,8]);
                ctx.globalAlpha=this.shield?1:this.shieldImpact*2;
                ctx.beginPath();ctx.arc(p.x,p.y-12,24+(this.shieldImpact?(1-this.shieldImpact*2)*12:0),0,Math.PI*2);ctx.stroke();ctx.restore();
            }
            if(p.moving){
                ctx.strokeStyle='#dce5da99';ctx.beginPath();ctx.moveTo(p.x,p.y+2);
                ctx.lineTo(p.x-this.trailX*8,p.y+2-this.trailY*8);ctx.stroke();
            }
            for(let j=0;j<this.support;j++) {
                const unit=this.wings[j];unit.x=p.x+(j?57:-57);unit.y=p.y+6;
                NL.drawCharacter(ctx,unit,c,s.game.reducedMotion,null);
            }
            ctx.fillStyle='#eee9da';ctx.font='13px Arial';ctx.textAlign='center';
            ctx.restore();
        }
    }
    Object.assign(NL,{KeeperBattle,battlefield});
})(globalThis.NumberLeft);
