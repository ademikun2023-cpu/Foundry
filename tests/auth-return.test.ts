import test from "node:test";
import assert from "node:assert/strict";
import {authReturn,loginIssue} from "../lib/auth-return";
test("Supabase callback errors in either URL component are classified without reflecting credentials",()=>{
  for(const sep of ["?","#"]){
    const url=new URL("https://example.com/dashboard"+sep+"error=access_denied&error_code=otp_expired&error_description=sensitive");
    const result=authReturn(url);
    assert.equal(result.error,"link");
    assert.doesNotMatch(loginIssue(result.error),/sensitive/);
  }
  assert.equal(authReturn(new URL("https://example.com/dashboard?sample=1#error=server_error")).error,"callback");
  assert.equal(authReturn(new URL("https://example.com/dashboard?sample=1#access_token=test")).callback,true);
  assert.equal(authReturn(new URL("https://example.com/dashboard?checkout=return&reference=12")).callback,false);
});
