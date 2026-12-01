// Companion effects use the same projectile list, collision pass and active time as player fire.
(function (NL) {
    'use strict';
    NL.companionSkills = [
        {name:'Protection pulse',icon:'protection-pulse',description:"Clears nearby hostile projectiles with a protective pulse.",cooldown:4, radius:78},
        {name:'Rapid fire',icon:'rapid-fire',description:"Fires thin, rapid shots at Keeper.",cooldown:.65, damage:1.2},
        {name:'Power shot',icon:'power-shot',description:"Fires a concentrated shot that deals extra damage.",cooldown:3.4, damage:7},
        {name:'Slow field',icon:'slow-field',description:"Slows incoming projectiles near you.",cooldown:5, duration:2.6,radius:108,speed:.45},
        {name:'Disruption',icon:'disruption',description:"Briefly makes Keeper take more damage. Each phase still needs its companion.",cooldown:4.8,duration:1.7,multiplier:1.4},
        {name:'Unity',icon:'unity',description:"Strengthens companion fire and sends a volley from all six allies.",cooldown:2.8,damage:1.4,multiplier:1.4}
    ];
    NL.skillMark=function(skill,maskId){
        return `<svg viewBox="0 0 32 32" aria-hidden="true">
            <defs><mask id="${maskId}" style="mask-type:alpha">
                <image href="assets/SVG/ui/${skill.icon}.svg" width="32" height="32"/>
            </mask></defs>
            <rect width="32" height="32" fill="currentColor" mask="url(#${maskId})"/>
        </svg>`;
    };
    function bolt(b,index,damage,kind) {
        const angle=index*Math.PI/3;
        const x=b.p.x+38*Math.cos(angle), y=b.p.y+24*Math.sin(angle)-16;
        if(y<=b.field.screenBottom)return;
        const speed=kind==='rapid'?425:330;
        b.shots.push({x,y,vx:(b.bossX-x)*speed/(y-b.field.screenBottom),vy:-speed,owner:'companion',
            colour:b.story.world.c.CYCLE_PALETTES[index].outline,kind,damage});
    }
    NL.updateCompanions=function(b,dt) {
        const count=b.stage+Number(b.joined);
        for(let i=0;i<count;i++){
            const skill=NL.companionSkills[i];
            b.skillCooldown[i]=Math.max(0,b.skillCooldown[i]-dt);
            if(b.skillCooldown[i]>0)continue;
            // Keep defensive abilities ready until a round is in range.
            if((i===0||i===3) && !b.hazards.some(h=>Math.hypot(h.x-b.p.x,h.y-b.p.y+12)<skill.radius))continue;
            b.skillCooldown[i]=skill.cooldown;
            if(i===0){
                b.greenRing=.45;
                b.hazards=b.hazards.filter(h=>Math.hypot(h.x-b.p.x,h.y-b.p.y+12)>skill.radius);
            }else if(i===1 || i===2)bolt(b,i,skill.damage,i===1?'rapid':'power');
            else if(i===3)b.slowField=skill.duration;
            else if(i===4)b.disruption=skill.duration;
            else for(let j=0;j<6;j++)bolt(b,j,skill.damage,'unity');
        }
    };
})(globalThis.NumberLeft);
