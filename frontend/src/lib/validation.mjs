export function emailError(value) {
 const email=value.trim();
 const parts=email.split('@');
 if(email.length>254||parts.length!==2)return 'Enter a valid email address.';
 const [local,domain]=parts;
 const valid=local.length>0&&local.length<=64&&/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local)&&!local.startsWith('.')&&!local.endsWith('.')&&!local.includes('..')&&domain.includes('.')&&domain.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))&&/^[a-z]{2,63}$/i.test(domain.split('.').at(-1));
 return valid?'':'Enter a valid email address.';
}
export function fieldError(name,type,value) {
 if(type==='email')return emailError(value);
 if(name==='name'&&(value.trim().length<2||value.trim().length>120||!/\p{L}/u.test(value)||/[\p{Cc}\p{Cf}<>]/u.test(value)))return 'Enter your full name using 2–120 characters.';
 if(type==='password'&&(new TextEncoder().encode(value).length>72||value.includes('\0')||!value.trim()))return 'Use a password containing more than spaces and at most 72 bytes.';
 return '';
}
