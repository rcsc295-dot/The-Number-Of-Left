// Display strings share stable character IDs with the gallery and both notification types.
(function (NL) {
    const copy={
        heading:'Special encounter',
        generous:['The Generous','An open hand holds a meeting for you.','They gave you one meeting.'],
        thief:['The Thief','Watch your pockets when they pass.','They took {n} from TIME HELD.'],
        'accidental-wanderer':['The Accidental Wanderer','A traveller with an unsteady step. Mind what you are carrying.','The collision scattered all {n} held meetings.'],
        lonely:['The Lonely','Someone has been looking for company.','They fall into step beside you.'],
        independent:['The Independent','Even a friend may choose another path.','Your friend has chosen to walk on alone.'],
        lastMeeting:'They have one meeting left with you. They keep it.',
        empty:'Your hands were empty.'
    };
    const ids=['generous','thief','lonely','independent','accidental-wanderer'];
    const visitors=ids.map(id=>({id,name:copy[id][0],description:copy[id][1],art:'assets/SVG/characters/'+id+'.svg'}));
    const byId=new Map(visitors.map(v=>[v.id,v]));
    function enable(w){
        w.visitors={next:w.time+5,index:0,notices:[],current:null,until:0};
    }
    function announce(w,v,message){
        w.visitors.notices.push({id:v.data.specialType,message});
    }
    function invite(w){
        const state=w.visitors;
        if(!state || w.time<state.next)return false;
        // Introduce everyone once, then let unexpected returns vary. The traveller is rare.
        const roll=w.rng();
        const id=state.index<ids.length ? ids[state.index] :
            roll<.08 ? 'accidental-wanderer' : ids[Math.floor((roll-.08)/.92*4)];
        let d=w.population.find(p=>p.id===id);
        if(!d){
            d=new NL.CharacterData(id,null,w.rng,w.c);
            NL.initializeIdentity(w,d);
            d.specialType=id;d.name=copy[id][0];d.encountersLeft=d.initialEncounters=4;
            NL.alignOpportunities(w,d);w.population.push(d);
        }
        if(d.active || (d.visits>0 && w.time<d.nextReturnAt) || d.permanentlyGone || d.lifeStatus!=='present' || !d.encountersLeft){
            state.index++;state.next=w.time+3;return false;
        }
        if(!w.recurrence.arrive(d))return false;
        state.index++;state.next=w.time+(state.index<ids.length?12:24)+w.rng()*5;
        return true;
    }
    function arrival(w,v){
        if(!byId.has(v.data.specialType))return;
        v.highlightUntil=w.time+5;
        if(v.data.specialType==='accidental-wanderer')v.visitLeft=15;
        announce(w,v,copy[v.data.specialType][1]);
    }
    function interact(w,v){
        if(!w.visitors)return;
        const d=v.data,id=d.specialType;
        if(!byId.has(id) || (v.state!=='present' && id!=='accidental-wanderer'))return;
        const distance=NL.distance(w.player,v);
        if(id==='lonely' && !v.spentVisit && distance<150){
            v.socialTarget={x:w.player.x,y:w.player.y,until:w.socialClock.time+.4};
        }
        if(id==='independent' && d.meaningfulFriend && d.follow.remaining>0){
            v.independentAt ??= w.time+4;
            if(w.time>=v.independentAt){
                w.recurrence.depart(v);announce(w,v,copy[id][2]);
            }
            return;
        }
        if(distance>17 || v.spentVisit || id==='independent')return;
        v.spentVisit=true;
        let message=copy[id][2], countStolen=0;
        const p=w.player;
        if(id==='lonely')NL.renewFollowing(w,d,'company');
        else {
            NL.alignOpportunities(w,p,true);
            if(id==='generous'){
                if(d.encountersLeft<=1){announce(w,v,copy.lastMeeting);return;}
                NL.alignOpportunities(w,d);
                p.opportunities.push(d.opportunities.pop());d.encountersLeft--;p.heldEncounters++;
            }else{
                const count=id==='thief'?Math.min(2,p.heldEncounters):p.heldEncounters;
                countStolen=count;
                p.opportunities.splice(p.opportunities.length-count,count);p.heldEncounters-=count;
                message=count?message.replace('{n}',String(count)):copy.empty;
            }
            w.meterPulse={direction:id==='generous'?'take':'give',time:w.c.METER_PULSE_SECONDS};
        }
        w.revision++;
        if (id === 'thief' && countStolen > 0) {
            w.visitorLoss = {x: v.x, y: v.y, amount: countStolen, until: w.time + 1.1};
            const notices = w.visitors;
            notices.notices = notices.notices.filter(notice => notice.id !== id);
            notices.notices.unshift({id, message});
            notices.until = w.time;
            v.state = 'departed';
            w.recurrence.finishDeparture(v);
        } else announce(w,v,message);
    }
    function show(g){
        const toast=g.ui['visitor-toast'],w=g.world,s=w?.visitors;
        const story=g.keeperStory;
        if(!s || g.scene!=='world' || (story && (story.phase!=='restored' || story.paused)) || g.panel || g.paused){
            toast.hidden=true;
            return;
        }
        if(w.time>=s.until){
            s.current=s.notices.shift();
            if(s.current){
                s.until=w.time+3.6;
                const entry=byId.get(s.current.id);
                toast.querySelector('img').src=entry.art;
                toast.querySelector('small').textContent=copy.heading;
                toast.querySelector('strong').textContent=entry.name;
                toast.querySelector('span').textContent=s.current.message;
            }
        }
        toast.hidden=!s.current;
        if(s.current)toast.style.opacity=String(NL.clamp(Math.min((s.until-w.time)/.35,(3.6-s.until+w.time)/.25),0,1));
    }
    Object.assign(NL,{restoredVisitors:visitors,visitorTypes:byId,enableVisitors:enable,inviteVisitor:invite,announceArrival:arrival,visitorContact:interact,showVisitorNotice:show});
})(globalThis.NumberLeft);
