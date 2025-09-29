import * as mc from "@minecraft/server";
import * as mcui from "@minecraft/server-ui";
import * as twfguide from "./guide";
import * as twfui from "./libs/twfui";

const debug = false;

/*  PROJECT NAMESPACE  */
const studio = 'twf'
const project = 'bmt'
const ns = studio+"_"+project+":"

const dimension_overworld = mc.world.getDimension("overworld");
const dimension_nether = mc.world.getDimension("nether");
const dimension_the_end = mc.world.getDimension("the_end");
const dimensions = [ dimension_overworld,
					 dimension_nether,
					 dimension_the_end
					];

// GUIDE

let project_global_settings = {
	DEBUG : false,
	PLAYER_SETTING_KEYS: {
		LT_SOUNDS_SETTING: 'twf_bmt_setting_sounds',
		LT_EQUIP_SETTING: 'twf_bmt_setting_equipment',
	}
}

// Check and initialise the world global settings if not already set 20240610
// If the global property is present on the world, use that value instead of the default above.
function initialise_global_defaults() {
	try {
		for(let prop in project_global_settings) {
			if(prop !== "PLAYER_SETTING_KEYS") {
				let curr_val = mc.world.getDynamicProperty(prop);
				if( curr_val === undefined) {
					mc.world.setDynamicProperty(prop, project_global_settings[prop]); // Initialise
				} else {  // Replace script defaults with world value
					project_global_settings[prop] = curr_val; // Initialise
				}
			}
		}
	} catch(error) {

	}
}

initialise_global_defaults();

//  The forms layout metadata is here because the settings scope is at the game loop level.
const forms_control_guide = {
	cache : {},
	start : "contents"
	// Dynamic button based content forms are generated here in the guide helper import
};

twfguide.init_forms(forms_control_guide, ns);

const BOOK_ID = "twf_bmt:guide";
const LT_NAME_GUIDE = "§l§4Bubble Book§r";

const static_items = [
	["twf_bmt:bubble_mixture",12]
];

twfui.show_forms_on_item_use({
	itemTypeId: BOOK_ID,
	forms_control: forms_control_guide,
	project_global_settings: project_global_settings,
	sound_open: "random.pop",
	sound_flag: "LT_SOUNDS_SETTING",
	item_top_up: static_items,
	item_top_up_flag: "LT_EQUIP_SETTING"
});


function give_spawn_item(player, itemTypeId, qty, name) {
	const initialised_on_spawn = itemTypeId + '_init';	
	if(player.getDynamicProperty(initialised_on_spawn) === undefined) {
		var item = new mc.ItemStack(itemTypeId, qty);
		item.nameTag = name;
		player.dimension.spawnItem(item, player.location);
		player.setDynamicProperty(initialised_on_spawn, 1);
		player.setDynamicProperty(project_global_settings["PLAYER_SETTING_KEYS"]["LT_SOUNDS_SETTING"], true);
	}
};

mc.world.afterEvents.playerSpawn.subscribe(event => {
	const players = mc.world.getPlayers( { playerId: event.playerId } );
	for ( let player of players ) {
		give_spawn_item(player, BOOK_ID, 1, LT_NAME_GUIDE);		
	}
});



function add_entity(entity, rider_name) {
	if(entity) {
		const scale = entity.getComponent( 'minecraft:scale' );
		// mc.world.sendMessage("Scale "+JSON.stringify(scale, undefined, 2));
		if(scale) {
			// mc.world.sendMessage(String(scale.value));
			if(scale.value > 1) {
				const rideable = entity.getComponent( 'minecraft:rideable' )
				
				if(rideable && rideable.seatCount > 0) {
					const riders = rideable.getRiders();
					
					if(!riders || riders.length == 0) {
						try {				
							const mob = entity.dimension.spawnEntity(rider_name, { x: entity.location.x+0.5, y: entity.location.y+1, z: entity.location.z+0.5 });
							if(mob) {
								rideable.addRider(mob);
								// mc.world.sendMessage("Added Salmon");
							};
						} catch(error) {
							
						};
					};
				};
			};
		};
	};
};


const housekeeping = [
	"/kill @r[type=twf_bmt:bubble]",
	add_entity
];

function lifecycle_twf_bmt_bubble() {
	// select one and pop it
	for(let dimension of dimensions) {
		if(dimension) {
			const entities = dimension.getEntities( { type: "twf_bmt:bubble" } );
			let entity = entities[Math.floor(Math.random() * entities.length)];
			//for(let entity of entities) {
			// add_entity(entity, "minecraft:pig");
			//};
			if(entity) {
				const x = entity.location.x;
				const y = entity.location.y;
				const z = entity.location.z;
				dimension.runCommandAsync("/playsound random.pop @p "+String(x)+" "+String(y)+" "+String(z)+" 1.0 0.2 1.0");
				entity.kill();
			};
		};
	};
};

const entity_backlog = new Map();
const entity_backlog_limit = 32;

function add_to_entity_backlog( pos, dimension, entity, mob) {
	let key = String(pos.x)+","+String(pos.y)+","+String(pos.z)
	
	entity_backlog.set( key, {d: dimension, p: pos, e: entity, m: mob} );	
};

function process_entity_backlog(time_limit) {
	const start_time = new Date().getTime();

	let remove_keys = [];
	
	for (let [key, val] of entity_backlog.entries()) {
		
		try {
			if(val) {
				val.d.runCommandAsync('/summon '+val.e+' '+val.p.x.toString()+' '+val.p.y.toString()+' '+val.p.z.toString());				
				// const entity = val.d.spawnEntity(val.e, val.p);

				/*
				const rideable = entity.getComponent( 'minecraft:rideable' )
					
				if(rideable && rideable.seatCount > 0) {
					const riders = rideable.getRiders();
					if(!riders || riders.length == 0) {
						try {
							const mob = val.d.spawnEntity(val.m, val.p);
							if(mob) {
								rideable.addRider(mob);
								mc.world.sendMessage("Added")
							};
						} catch(error) {
							mc.world.sendMessage(error+" "+error.stack);
						};
					};
				};
				*/
				remove_keys.push(key);
			};

		} catch(error) {
			// mc.world.sendMessage(error+" "+error.stack);			
			remove_keys.push(key);
		};
		
		if(new Date().getTime() - start_time >= time_limit) {
			break
		}
	}
	
	remove_keys.forEach((key) => {
		entity_backlog.delete(key)
	});
};


function knockback_things(source, entity_type) {
	let entities = source.dimension.getEntities( { type: entity_type, location: source.location, maxDistance: 16, closest: 16 } );
	
	let d2 = 0;
	let dx = 0;
	let dz = 0;
	let fh = -1.5
	let fv = 0.01
	let angle = 0;
	
	for(let entity of entities) {
		
		dz = source.location.z - entity.location.z;
		dx = source.location.x - entity.location.x;

		d2 = Math.sqrt(dx * dx + dz * dz);
		if ( d2 > 0 ) {
			
			angle = Math.atan2( dz, dx );
			dx = Math.cos(angle)
			dz = Math.sin(angle)
			entity.clearVelocity()
			entity.applyKnockback( dx, dz, fh, fv );
		};
	};	
	
};

function fan_fixed_tick() {
	// apply knockback to all bubbles within a small radius
	
	const fans_ow = dimension_overworld.getEntities( { type: "twf_bmt:fan_fixed" } );
	const fans_nether = dimension_overworld.getEntities( { type: "twf_bmt:fan_fixed" } );
	const fans_end = dimension_overworld.getEntities( { type: "twf_bmt:fan_fixed" } );
	
	for(let dimens of dimensions) {
		const fans = dimens.getEntities( { type: "twf_bmt:fan_fixed" } );
		if(fans && fans.length > 0) {
			let source = fans[Math.floor(Math.random() * fans.length)];

			knockback_things(source, "twf_bmt:bubble");
			knockback_things(source, "twf_bmt:bubble_energy");
		};
	};
};


mc.system.runInterval(() => {
	try {
		// mc.world.sendMessage("Tick");
		
		// lifecycle_twf_bmt_bubble();
		
		// Drain pending entity creates
		
		process_entity_backlog(4);
		fan_fixed_tick();
		
	} catch(error) {
		if(debug) mc.world.sendMessage("[TWF] Error in mc.system.runInterval: "+String(error)+" "+String(error.stack));
	};
}, 3);

const colours_list = [
	"white",
	"orange",
	"magenta",
	"lightblue",
	"yellow",
	"lime",
	"pink",
	"gray",
	"lightgray",
	"cyan",
	"purple",
	"blue",
	"brown",
	"green",
	"red",
	"black"
]

mc.world.afterEvents.itemUse.subscribe((event) => {
	const { source, itemStack } = event;

	if (!(source instanceof mc.Player)) return;

	// 20240718 refactor to allow multiple checks
	if (itemStack.typeId === "twf_bmt:bubble_wand") {
		let dir = source.getViewDirection();
		let angle = Math.atan2(dir.z, dir.x);
		let dz = source.location.z + 0.8 * Math.sin(angle);
		let dx = source.location.x + 0.8 * Math.cos(angle);
		source.dimension.runCommandAsync("/summon twf_bmt:bubble "+String(dx)+" "+String(source.location.y+0.6)+" "+String(dz));
		knockback_things(source, "twf_bmt:bubble");

	} else if (itemStack.typeId === "twf_bmt:fan") {
		// apply knockback to all bubbles within a small radius
		knockback_things(source, "twf_bmt:bubble");
		knockback_things(source, "twf_bmt:bubble_energy");
	} else {
		let dir = source.getViewDirection();
		let angle = Math.atan2(dir.z, dir.x);
		let dz = source.location.z + 0.8 * Math.sin(angle);
		let dx = source.location.x + 0.8 * Math.cos(angle);

		for(let colour of colours_list) {
			if (itemStack.typeId === "twf_bmt:bubble_wand_"+colour) {
				source.dimension.runCommandAsync("/summon twf_bmt:bubble "+String(dx)+" "+String(source.location.y+0.6)+" "+String(dz));
				source.dimension.runCommandAsync("/execute at "+source.name+" run event entity @e[type=twf_bmt:bubble,r=2] twf_bmt:bubble_dye_"+colour);
				knockback_things(source, "twf_bmt:bubble");
			}
		}
	} 	
});

mc.world.afterEvents.entityHurt.subscribe((event) => {
	const { damageSource, hurtEntity } = event;
	if (damageSource) {
		if (!(damageSource.damagingEntity instanceof mc.Player)) return;
		if (damageSource.cause !== "entityAttack") return;
		let inv = damageSource.damagingEntity.getComponent( 'inventory' ).container;
		if(inv) {
			let comp = damageSource.damagingEntity.getComponent("equippable");
			if(comp) {
				let dev = comp.getEquipment("Mainhand");
				if(dev) {
					if(!dev.typeId.includes('twf_bmt:bubble_wand')) {
						
						return; // Has to be a bubble wand
					}
					let source = damageSource.damagingEntity;
					source.dimension.runCommandAsync("/summon twf_bmt:bubble "+String(hurtEntity.location.x)+" "+String(hurtEntity.location.y+0.1)+" "+String(hurtEntity.location.z));
					if(Math.random() > 0.5) {
						source.dimension.runCommandAsync("/summon twf_bmt:bubble "+String(hurtEntity.location.x)+" "+String(hurtEntity.location.y+0.1)+" "+String(hurtEntity.location.z));
					};
					if(Math.random() > 0.5) {
						source.dimension.runCommandAsync("/summon twf_bmt:bubble "+String(hurtEntity.location.x)+" "+String(hurtEntity.location.y+0.1)+" "+String(hurtEntity.location.z));
					};
					if(false && dev.typeId.includes('twf_bmt:bubble_wand_')) {
						// coloured bubble
						let colour = dev.typeId.replace('twf_bmt:bubble_wand_','');
						
						source.dimension.runCommandAsync("/execute at "+source.name+" run event entity @e[type=twf_bmt:bubble,r=2] twf_bmt:bubble_dye_"+colour);					
					}
					knockback_things(source, "twf_bmt:bubble");
				}
			}
		}
	}
});

const payload_types = [
	"twf_bmt:bubble_payload_tnt_minecart",
	"twf_bmt:bubble_payload_cave_spider",
	"twf_bmt:bubble_payload_silverfish",
	"twf_bmt:bubble_payload_magmacube"
]

mc.world.afterEvents.itemUseOn.subscribe((event) => {
	const { source, block, itemStack } = event;

	if (!(source instanceof mc.Player)) return;

	if (itemStack.typeId === "twf_bmt:bubble_mixture") {
		let num = 3+Math.floor(Math.random() * 6)
		for(let i = 0; i < num; i++) {
			source.dimension.runCommandAsync("/summon twf_bmt:bubble "+String(block.location.x+0.6-Math.random()*0.2)+" "+String(block.location.y+1.01)+" "+String(block.location.z+0.6-Math.random()*0.2));
		};
		source.playSound("random.pop")
		return;
	};

	if (itemStack.typeId === "twf_bmt:bubble_mixture_nrk") {
		let px, py, pz;

		for(let i = 0; i < payload_types.length; i++) {
			px = block.location.x+0.7-Math.random()*0.4
			py = block.location.y+1.01
			pz = block.location.z+0.7-Math.random()*0.4
			add_to_entity_backlog( {x: px, y: py, z: pz }, source.dimension, payload_types[i])
		};
		let num = 2+Math.floor(Math.random() * 7)
		for(let i = 0; i < num; i++) {
			px = block.location.x+0.7-Math.random()*0.4
			py = block.location.y+1.01
			pz = block.location.z+0.7-Math.random()*0.4
			add_to_entity_backlog( {x: px, y: py, z: pz }, source.dimension, payload_types[Math.floor(Math.random() * payload_types.length)])
		};
		source.playSound("random.pop")
		return;
	};

	if (itemStack.typeId === "twf_bmt:bubble_mixture_tnt") {
		let num = 2+Math.floor(Math.random() * 7)
		let px, py, pz;
		for(let i = 0; i < num; i++) {
			px = block.location.x+0.7-Math.random()*0.4
			py = block.location.y+1.01
			pz = block.location.z+0.7-Math.random()*0.4
			add_to_entity_backlog( {x: px, y: py, z: pz }, source.dimension, "twf_bmt:bubble_energy")
		};
		source.playSound("random.pop")
		return;
	};
	
});