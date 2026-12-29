// Generated from the eight pinned trials by tools/lbg/box2d/record.py.
export const trials={
  "lunar": {
    "initial": {
      "line": 71,
      "config": {
        "angle_control_gain": 0.5,
        "angle_target_limit": 0.4,
        "angle_vx_gain": 1.0,
        "angle_x_gain": 0.5,
        "angular_velocity_gain": 1.0,
        "contact_descent_gain": 0.65,
        "engine_deadband": 0.05,
        "hover_x_gain": 0.55,
        "hover_y_gain": 0.5,
        "low_altitude_y": 0.2,
        "structural_contact_landing_mode": false,
        "vertical_velocity_gain": 0.5
      }
    },
    "contact": {
      "line": 72,
      "config": {
        "angle_control_gain": 0.5,
        "angle_target_limit": 0.4,
        "angle_vx_gain": 1.0,
        "angle_x_gain": 0.5,
        "angular_velocity_gain": 1.0,
        "contact_descent_gain": 0.65,
        "engine_deadband": 0.05,
        "hover_x_gain": 0.55,
        "hover_y_gain": 0.5,
        "low_altitude_y": 0.2,
        "structural_contact_landing_mode": true,
        "vertical_velocity_gain": 0.5
      }
    },
    "tuned": {
      "line": 79,
      "config": {
        "angle_control_gain": 0.5,
        "angle_target_limit": 0.4,
        "angle_vx_gain": 0.7,
        "angle_x_gain": 0.5,
        "angular_velocity_gain": 1.0,
        "contact_descent_gain": 0.65,
        "engine_deadband": 0.03,
        "hover_x_gain": 0.55,
        "hover_y_gain": 0.35,
        "low_altitude_y": 0.2,
        "structural_contact_landing_mode": false,
        "vertical_velocity_gain": 0.5
      }
    }
  },
  "walker": {
    "initial": {
      "line": 74,
      "config": {
        "gait_period": 48,
        "hip_amplitude": 0.65,
        "hull_angle_gain": 0.8,
        "hull_velocity_gain": 0.18,
        "knee_drive": 0.8,
        "recovery_angle": 0.45,
        "recovery_knee": 0.9,
        "stance_knee": -0.35,
        "structural_contact_recovery_modes": false
      }
    },
    "tuned": {
      "line": 80,
      "config": {
        "gait_period": 36,
        "hip_amplitude": 0.9,
        "hull_angle_gain": 0.8,
        "hull_velocity_gain": 0.18,
        "knee_drive": 0.75,
        "recovery_angle": 0.45,
        "recovery_knee": 0.9,
        "stance_knee": -0.35,
        "structural_contact_recovery_modes": false
      }
    },
    "gait1": {
      "line": 704,
      "config": {
        "gait_period": 48,
        "hip_amplitude": 0.65,
        "hull_angle_gain": 0.8,
        "hull_velocity_gain": 0.18,
        "knee_drive": 0.8,
        "recovery_angle": 0.45,
        "recovery_knee": 0.9,
        "stance_knee": -0.35,
        "structural_state_machine_walker": true,
        "walker_action_scale": 0.6,
        "walker_hip_damping": 0.25,
        "walker_hip_gain": 0.9,
        "walker_hull_angle_gain": 0.9,
        "walker_hull_angular_velocity_gain": 1.8,
        "walker_knee_damping": 0.25,
        "walker_knee_gain": 4.0,
        "walker_moving_hip_target": 1.1,
        "walker_moving_knee_target": -0.6,
        "walker_overspeed_switch": 1.2,
        "walker_push_off_knee_switch": 0.88,
        "walker_push_off_knee_target": 1.0,
        "walker_put_down_hip_target": 0.1,
        "walker_speed": 0.26,
        "walker_support_behind_threshold": 0.1,
        "walker_support_increment": 0.03,
        "walker_support_knee_angle": 0.1,
        "walker_vertical_damping": 15.0
      }
    },
    "gait2": {
      "line": 717,
      "config": {
        "gait_period": 48,
        "hip_amplitude": 0.65,
        "hull_angle_gain": 0.8,
        "hull_velocity_gain": 0.18,
        "knee_drive": 0.8,
        "recovery_angle": 0.45,
        "recovery_knee": 0.9,
        "stance_knee": -0.35,
        "structural_state_machine_walker": true,
        "walker_action_scale": 0.55,
        "walker_hip_damping": 0.25,
        "walker_hip_gain": 0.9,
        "walker_hull_angle_gain": 0.9,
        "walker_hull_angular_velocity_gain": 1.8,
        "walker_knee_damping": 0.25,
        "walker_knee_gain": 4.0,
        "walker_moving_hip_target": 1.1,
        "walker_moving_knee_target": -0.6,
        "walker_overspeed_switch": 1.2,
        "walker_push_off_knee_switch": 0.88,
        "walker_push_off_knee_target": 1.0,
        "walker_put_down_hip_target": 0.1,
        "walker_speed": 0.279,
        "walker_support_behind_threshold": 0.1,
        "walker_support_increment": 0.03,
        "walker_support_knee_angle": 0.1,
        "walker_vertical_damping": 15.0
      }
    },
    "improved": {
      "line": 727,
      "config": {
        "gait_period": 48,
        "hip_amplitude": 0.65,
        "hull_angle_gain": 0.8,
        "hull_velocity_gain": 0.18,
        "knee_drive": 0.8,
        "recovery_angle": 0.45,
        "recovery_knee": 0.9,
        "stance_knee": -0.35,
        "structural_state_machine_walker": true,
        "walker_action_scale": 0.53,
        "walker_hip_damping": 0.25,
        "walker_hip_gain": 0.9,
        "walker_hull_angle_gain": 0.9,
        "walker_hull_angular_velocity_gain": 2.1,
        "walker_knee_damping": 0.25,
        "walker_knee_gain": 4.0,
        "walker_moving_hip_target": 1.1,
        "walker_moving_knee_target": -0.6,
        "walker_overspeed_switch": 1.2,
        "walker_push_off_knee_switch": 0.88,
        "walker_push_off_knee_target": 1.0,
        "walker_put_down_hip_target": 0.1,
        "walker_speed": 0.275,
        "walker_support_behind_threshold": 0.1,
        "walker_support_increment": 0.03,
        "walker_support_knee_angle": 0.1,
        "walker_vertical_damping": 15.0
      }
    }
  }
};
