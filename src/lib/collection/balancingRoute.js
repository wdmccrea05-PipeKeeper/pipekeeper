import {resolveSpecializationGoal} from './specializationGoals';
export function balancingReviewLink(goal){
  return {to:'/Insights?tab=pairings&balancing=1&goal='+resolveSpecializationGoal(goal),label:'Review & apply collection balancing'};
}
