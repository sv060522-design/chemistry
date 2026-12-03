import test from "node:test";
import assert from "node:assert/strict";
import {cabinetRole} from "../src/lib/cabinet";

test("old devices with both logins browse as a teacher until a pupil cabinet is chosen",()=>{
  assert.equal(cabinetRole("/course",undefined,true),"teacher");
  assert.equal(cabinetRole("/work",undefined,true),"student");
  assert.equal(cabinetRole("/profile","teacher",true),"student");
  assert.equal(cabinetRole("/teacher","student",true),"teacher");
  assert.equal(cabinetRole("/course",undefined,false),"student");
});

test("shared learning pages keep the role of their own tab",()=>{
  for (const route of ["/","/course/aluminium","/practice","/olympiad","/lab","/accounts","/assignment/code"]) {
    assert.equal(cabinetRole(route,"teacher",true),"teacher");
    assert.equal(cabinetRole(route,"student",true),"student");
  }
});
