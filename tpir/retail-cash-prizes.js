import {initializeRetailRandom} from './retail-random.js';
export function selectCashPrize(ex,screen){
  const count=ex.tp_cash_choices(screen);
  if(!count)throw Error(`Unrecovered cash prize for screen ${screen}`);
  initializeRetailRandom(ex);
  const prize=ex.tp_cash_prize(screen,count===1?0:ex.tp_rng_range(0,count-1));
  if(!prize)throw Error('Invalid original cash-prize selection');
  return prize;
}
// These welcome recordings share the screen's original Welcome text, whose
// prize token is bound by the original cash model. Keep that association
// explicit instead of guessing which numeric suffixes belong to other text.
export function bindCashPrizeCaption(audio,prize){
  const welcome=audio.text?.get('Welcome');
  if(!welcome)return;
  const amount=prize.toLocaleString('en-US');
  const caption=welcome.replaceAll('{grandPrize}',`$${amount}`).replaceAll('{bigPrize}',amount);
  for(const [name,entry] of audio.names)if(/^Speech_(Checkout|Cliffhangers|ShellGame)_Welcome_\d+$/i.test(name))entry.caption=caption;
}
