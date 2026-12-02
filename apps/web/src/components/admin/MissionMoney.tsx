import React from 'react';
import { InfoTile } from './AdminUi';
import type { AdminMission } from './adminTypes';

/** The money of one job: the cash the client paid the artisan, and what the artisan owes or paid El 7al for it. */
export const MissionMoney: React.FC<{ mission: AdminMission }> = ({ mission }) => {
  const paid = mission.declaredAmount;
  const charge = mission.artisanCharge;
  const total = charge ? charge.commission + charge.activation : 0;
  return (
    <div className="grid grid-cols-2 gap-2">
      <InfoTile label="Payé par le client (espèces)">
        <span className="text-sm">{paid ? `${Number(paid)} TND` : '–'}</span>
      </InfoTile>
      <InfoTile label="Commission de l’artisan">
        {charge ? (
          <>
            <span className="block text-sm">{total} TND</span>
            {charge.activation > 0 && <span className="block">dont {charge.activation} TND d’activation</span>}
            <span className={`block ${charge.unpaid > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {charge.unpaid > 0 ? `À payer : ${charge.unpaid} TND` : 'Payée'}
            </span>
          </>
        ) : (
          <span className="text-sm">–</span>
        )}
      </InfoTile>
    </div>
  );
};
