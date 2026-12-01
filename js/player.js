// PLAYER — one responsibility; shared systems live on NumberLeft.
(function () {
    'use strict';
    const NL = (globalThis.NumberLeft ||= {});
    class Player {
        constructor(c) {
            this.x = c.WIDTH / 2;
            this.y = NL.environment(c).y + 12;
            this.vx = 0;
            this.vy = 0;
            this.step = 0;
            this.moving = false;
            this.heldEncounters = 0;
            this.totalTaken = 0;
            this.moveTarget = null;
            this.isPlayer = true;
            this.assimilation = 0;
            this.friendCount = 0;
            this.stay = { id: null, elapsed: 0, complete: false };
            this.opacity = 1;
            this.visual = {
                ...c.BODY,
                bodyColor: c.ASSIMILATION.BLACK,
                worldColor: c.CYCLE_PALETTES[0].body,
                outlineColor: c.CYCLE_PALETTES[0].outline
            };
        }

        update(dt, input, locked, world) {
            const config = world.c;
            this.friendCount = world.population.filter((d) =>
                d.meaningfulFriend && d.relationship === 'FRIEND' &&
                !d.briefEncounter && !NL.isBloodRelative(d)
            ).length;
            const target = Math.min(1, this.friendCount / config.ASSIMILATION.FRIENDS);
            this.assimilation += NL.clamp(target - this.assimilation,
                -dt / config.ASSIMILATION.SECONDS, dt / config.ASSIMILATION.SECONDS);
            const beforeX = this.x, beforeY = this.y;
            if (world.keeperReleased && input.keys.has('Space')) {
                this.moveTarget = null;
                this.vx = this.vy = 0;
                this.moving = false;
                const near = world.nearest();
                if (near?.data.kind === 'person') {
                    if (this.stay.id !== near.data.id)
                        this.stay = { id: near.data.id, elapsed: 0, complete: false };
                    this.stay.elapsed += dt;
                    near.pauseLeft = Math.max(near.pauseLeft, 0.2);
                    if (!this.stay.complete && this.stay.elapsed >= config.STAY_SECONDS) {
                        this.stay.complete = true;
                        world.lastActivity = world.time;
                        NL.registerMeeting(world, near.data);
                        const last = near.data.history.findLast((h) => h.type === 'stay');
                        if (!last || world.socialClock.time - last.at >= 12) {
                            NL.recordInteraction(world, near.data, 'stay');
                            if (near.data.meaningfulFriend) NL.changeStrength(near.data, 2);
                            NL.keeperReaction(world, 'notice', 'stay-' + world.time, 'For a moment, you share the same place.');
                        }
                    }
                } else this.stay = { id: null, elapsed: 0, complete: false };
                return;
            }
            this.stay = { id: null, elapsed: 0, complete: false };
            let moveX = input.x;
            let moveY = input.y;
            const keyboardMoving = moveX !== 0 || moveY !== 0;
            if (keyboardMoving) {
                this.moveTarget = null;
            }
            if (locked) {
                this.vx = 0;
                this.vy = 0;
                this.moving = false;
                return;
            }
            if (this.moveTarget) {
                moveX = this.moveTarget.x - this.x;
                moveY = this.moveTarget.y - this.y;
                if (
                    Math.hypot(moveX, moveY) <=
                    Math.max(2, config.PLAYER_SPEED * dt)
                ) {
                    if (NL.distance(this, this.moveTarget) > 0.01) world.lastActivity = world.time;
                    this.x = this.moveTarget.x;
                    this.y = this.moveTarget.y;
                    this.moveTarget = null;
                    this.vx = 0;
                    this.vy = 0;
                    this.moving = false;
                    return;
                }
            }
            const length = Math.hypot(moveX, moveY) || 1;
            const ease = 1 - Math.exp(-config.PLAYER_RESPONSE * dt);
            this.vx = NL.lerp(
                this.vx,
                (moveX / length) * config.PLAYER_SPEED,
                ease
            );
            this.vy = NL.lerp(
                this.vy,
                (moveY / length) * config.PLAYER_SPEED,
                ease
            );
            const bounds = world.bounds;
            this.x = NL.clamp(this.x + this.vx * dt, bounds.left, bounds.right);
            this.y = NL.clamp(this.y + this.vy * dt, bounds.top, bounds.bottom);
            NL.keepInEnvironment(world, this);
            this.moving = Math.hypot(this.x - beforeX, this.y - beforeY) > 0.001;
            if (this.moving && (keyboardMoving || this.moveTarget)) world.lastActivity = world.time;
            if (this.moving) {
                this.step += dt * 11;
                world.tutorial.moved = true;
            }
        }
    }
    Object.assign(NL, { Player });
})();
